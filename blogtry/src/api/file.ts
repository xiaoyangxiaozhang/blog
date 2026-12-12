import { compressImage, hasTIFFHeader, type ImageUploadOptions } from '@/utils/imageUpload'
import { keepOriginalImages } from '@/utils/imageUploadPreference'
export { compressImage } from '@/utils/imageUpload'

import request from "@/utils/request";
import type { AxiosError } from 'axios'
import type { FileInfo, FileListData, FileListQuery } from "@/types/file";

/**
 * 上传文件响应接口
 */
export interface UploadResponse {
  file_url: string
  file_name: string
  file_size: number
}

export interface UploadProgress {
  loaded: number
  total: number
  percentage: number
}

export interface UploadOptions extends ImageUploadOptions {
  onProgress?: (progress: UploadProgress) => void
  maxRetries?: number
  signal?: AbortSignal
}

export interface ImageCompressionResponse {
  file: FileInfo
  original_size: number
  compressed_size: number
  saved_bytes: number
  saved_percent: number
  replaced_references: number
}

export type FileScope = 'blog' | 'kimidou'

const getFileBasePath = (scope: FileScope = 'blog') => scope === 'kimidou' ? '/admin/kimidou/files' : '/admin/files'

interface ChunkUploadInitResponse {
  upload_id: string
  chunk_size: number
  total_chunks: number
  uploaded_chunks: number[]
  completed: boolean
  file?: UploadResponse
}

interface ChunkUploadResponse {
  upload_id: string
  chunk_index: number
  uploaded_chunks: number[]
  completed: boolean
  file?: UploadResponse
}

export const CHUNK_UPLOAD_THRESHOLD = 10 * 1024 * 1024
const RAW_IMAGE_PATTERN = /\.(dng|tif|tiff)$/i
const DEFAULT_MAX_RETRIES = 3
const CHUNK_UPLOAD_GONE = 40007
const CHUNK_UPLOAD_STORAGE_PREFIX = 'blogtry:chunk-upload:'

export const isRawImageFile = (file: File) => (
  RAW_IMAGE_PATTERN.test(file.name) || ['image/x-adobe-dng', 'image/dng'].includes(file.type)
)

const emitProgress = (onProgress: UploadOptions['onProgress'], loaded: number, total: number) => {
  if (!onProgress) return
  const safeTotal = Math.max(total, 1)
  const safeLoaded = Math.min(Math.max(loaded, 0), total)
  onProgress({
    loaded: safeLoaded,
    total,
    percentage: Math.round((safeLoaded / safeTotal) * 100)
  })
}

const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) {
    const error = new Error('上传已取消')
    error.name = 'AbortError'
    throw error
  }
}

const waitForRetry = async (attempt: number, signal?: AbortSignal) => {
  throwIfAborted(signal)
  await new Promise<void>(resolve => {
    const finish = () => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }
    const abort = () => {
      window.clearTimeout(timer)
      finish()
    }
    const timer = window.setTimeout(finish, Math.min(1000 * 2 ** attempt, 8000))
    signal?.addEventListener('abort', abort, { once: true })
  })
  throwIfAborted(signal)
}

const getChunkUploadFile = (file?: UploadResponse): UploadResponse => {
  if (!file?.file_url) {
    throw new Error('上传完成但服务器未返回文件地址')
  }
  return file
}

const getChunkUploadStorageKey = (file: File, type: string) => {
  return `${CHUNK_UPLOAD_STORAGE_PREFIX}${encodeURIComponent(`${file.name}:${file.size}:${file.lastModified}:${type}`)}`
}

const getStoredUploadId = (key: string) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

const setStoredUploadId = (key: string, uploadId: string) => {
  try {
    window.localStorage.setItem(key, uploadId)
  } catch {
    // 隐私模式或存储空间不足时仍允许本次上传继续进行。
  }
}

const removeStoredUploadId = (key: string) => {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // 忽略不可用的本地存储。
  }
}

// 仅查询进度和幂等的分片 PUT 可以自动重试，创建任务失败不能直接重发。
const retryChunkRequest = async <T>(
  send: () => Promise<T>,
  { signal, maxRetries = DEFAULT_MAX_RETRIES }: UploadOptions
): Promise<T> => {
  for (let attempt = 0; ; attempt++) {
    throwIfAborted(signal)
    try {
      return await send()
    } catch (error) {
      throwIfAborted(signal)
      const { response, code } = error as AxiosError
      const transient = response
        ? response.status >= 500 || response.status === 408 || response.status === 429
        : code === 'ERR_NETWORK' || code === 'ECONNABORTED' || code === 'ETIMEDOUT'
      if (!transient || attempt >= maxRetries) throw error
      await waitForRetry(attempt, signal)
    }
  }
}

const getChunkStatus = async (uploadId: string, options: UploadOptions) => {
  try {
    return await retryChunkRequest(() => request.get<unknown, ChunkUploadInitResponse>(
      `/admin/files/chunk/${encodeURIComponent(uploadId)}`, { signal: options.signal }
    ), options)
  } catch (error) {
    const { response } = error as AxiosError<{ code: number }>
    // 仅由上传接口明确确认任务已失效。网关的普通 404 也不能清空断点。
    if (response?.status === 404 && response.data?.code === CHUNK_UPLOAD_GONE) return null
    throw error
  }
}

const uploadFileInChunks = async (file: File, type: string, options: UploadOptions): Promise<UploadResponse> => {
  throwIfAborted(options.signal)
  const storageKey = getChunkUploadStorageKey(file, type)
  let uploadId = getStoredUploadId(storageKey)
  let status: ChunkUploadInitResponse | null = null

  if (uploadId) {
    status = await getChunkStatus(uploadId, options)
    if (status === null) {
      removeStoredUploadId(storageKey)
      uploadId = null
    }
  }

  if (!uploadId) {
    throwIfAborted(options.signal)
    const createdStatus: ChunkUploadInitResponse = await request.post('/admin/files/chunk/init', {
      file_name: file.name,
      file_size: file.size,
      file_type: file.type || 'application/octet-stream',
      upload_type: type
    }, { signal: options.signal })
    status = createdStatus
    uploadId = createdStatus.upload_id
    setStoredUploadId(storageKey, uploadId)
  }

  if (!status || !uploadId) {
    throw new Error('无法创建大文件上传任务')
  }

  if (status.completed) {
    const result = getChunkUploadFile(status.file)
    removeStoredUploadId(storageKey)
    emitProgress(options.onProgress, file.size, file.size)
    return result
  }

  const chunkSize = status.chunk_size
  const uploadedChunks = new Set(status.uploaded_chunks || [])
  let uploadedBytes = 0
  uploadedChunks.forEach(index => {
    const start = index * chunkSize
    uploadedBytes += Math.max(0, Math.min(chunkSize, file.size - start))
  })
  emitProgress(options.onProgress, uploadedBytes, file.size)

  // 分片已齐但上次合并失败时，空包重试末片，服务端直接复用已落盘的分片。
  const mergeOnly = status.total_chunks > 0 && uploadedChunks.size === status.total_chunks
  for (let index = mergeOnly ? status.total_chunks - 1 : 0; index < status.total_chunks; index += 1) {
    throwIfAborted(options.signal)
    if (!mergeOnly && uploadedChunks.has(index)) continue

    const start = index * chunkSize
    const end = Math.min(start + chunkSize, file.size)
    const chunk = mergeOnly ? new Blob() : file.slice(start, end)
    const result = await retryChunkRequest(() => request.put<unknown, ChunkUploadResponse>(
      `/admin/files/chunk/${encodeURIComponent(uploadId)}/${index}`, chunk, {
        headers: { 'Content-Type': 'application/octet-stream' },
        timeout: 0,
        signal: options.signal,
        onUploadProgress: event => {
          emitProgress(options.onProgress, uploadedBytes + Math.min(event.loaded || 0, chunk.size), file.size)
        }
      }
    ), options)

    uploadedChunks.add(index)
    uploadedBytes += chunk.size
    emitProgress(options.onProgress, uploadedBytes, file.size)
    if (result.completed) {
      const completedFile = getChunkUploadFile(result.file)
      removeStoredUploadId(storageKey)
      return completedFile
    }
  }

  const completedStatus = await getChunkStatus(uploadId, options)
  const result = getChunkUploadFile(completedStatus?.file)
  removeStoredUploadId(storageKey)
  emitProgress(options.onProgress, file.size, file.size)
  return result
}

/**
 * 上传文件
 * @param {File} file - 要上传的文件
 * @param {string} [type='image'] - 文件类型（默认为'image'）
 * @returns {Promise<UploadResponse>} 上传结果
 */
export async function uploadFile(file: File, type = 'image', options: UploadOptions = {}): Promise<UploadResponse> {
  const keepOriginal = options.keepOriginal ?? keepOriginalImages.value
  if (keepOriginal && (isRawImageFile(file) || await hasTIFFHeader(file))) {
    throw new Error('RAW/TIFF 上传会转换为 JPEG 预览，无法保留原文件。请关闭保留原图，或选择 JPEG、PNG、WebP、GIF。')
  }
  const uploadTarget = await compressImage(file, { keepOriginal })
	const publicUpload = ['avatar', 'cat_moment', 'kimidou_moment', 'kimidou_cover'].includes(type.toLowerCase())

  if (uploadTarget.size >= CHUNK_UPLOAD_THRESHOLD) {
	    if (publicUpload) throw new Error('头像或基米斗图片不能超过10MB')
    return uploadFileInChunks(uploadTarget, type, options)
  }

  const formData = new FormData();
  formData.append("file", uploadTarget);
  formData.append("type", type);
  try {
    return await request.post(publicUpload ? "/upload" : "/admin/files", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: event => {
        emitProgress(options.onProgress, event.loaded || 0, uploadTarget.size)
      }
    });
  } catch (error: any) {
    // 尝试从响应中提取详细错误信息
    if (error.response?.data?.message) {
      throw new Error(error.response.data.message);
    }
    throw error;
  }
}

/**
 * 获取文件列表
 * @param {FileListQuery} params - 查询参数
 * @returns {Promise<FileListData>} 文件列表
 */
export function getFileList(params: FileListQuery, scope: FileScope = 'blog'): Promise<FileListData> {
	return request.get(getFileBasePath(scope), { params });
}

/**
 * 删除文件
 * @param {number} id - 文件ID
 * @returns {Promise<void>} 
 */
export function deleteFile(id: number, scope: FileScope = 'blog'): Promise<void> {
	return request.delete(`${getFileBasePath(scope)}/${id}`);
}

/**
 * 在服务端压缩一张图片，并生成新的文件记录。
 */
export function compressManagedImage(id: number, quality = 80, replaceReferences = false, scope: FileScope = 'blog'): Promise<ImageCompressionResponse> {
	return request.post(`${getFileBasePath(scope)}/${id}/compress`, { quality, replace_references: replaceReferences }, { timeout: 0 })
}
