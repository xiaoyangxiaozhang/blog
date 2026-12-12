import { getJpegCompressionSize, JPEG_QUALITY, type JpegCompressionResult } from './jpegCompression'
import JpegCompressionWorker from './jpegCompression.worker?worker'

export { IMAGE_COMPRESSION_THRESHOLD, IMAGE_MAX_DIMENSION } from './jpegCompression'

export interface ImageUploadOptions {
  keepOriginal?: boolean
}

export async function hasTIFFHeader(file: File): Promise<boolean> {
  try {
    const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer())
    return bytes.length === 4 && (
      (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0 && bytes[3] === 0x2a)
    )
  } catch {
    return false
  }
}

export async function hasJPEGHeader(file: File): Promise<boolean> {
  const header = new Uint8Array(await file.slice(0, 3).arrayBuffer())
  return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
}

async function compressJpegInWorker(file: File): Promise<Blob | null> {
  const worker = new JpegCompressionWorker()
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<JpegCompressionResult>) => {
        if ('blob' in data) resolve(data.blob)
        else reject(new Error('JPEG compression failed in the worker'))
      }
      worker.onerror = reject
      worker.onmessageerror = reject
      worker.postMessage(file)
    })
  } finally {
    worker.terminate()
  }
}

async function compressJpegOnMainThread(file: File): Promise<Blob | null> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('无法读取图片'))
      element.src = objectUrl
    })
    const size = getJpegCompressionSize(file.size, image.naturalWidth, image.naturalHeight)
    if (!size) return null

    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(image, 0, 0, size.width, size.height)
    return await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

// Only JPEG photos are re-encoded. PNG text/alpha and GIF/APNG/WebP animation
// retain their bytes, dimensions and frames; delivery variants use the image proxy.
export async function compressImage(file: File, options: ImageUploadOptions = {}): Promise<File> {
  if (options.keepOriginal || file.type !== 'image/jpeg') return file

  try {
    if (!await hasJPEGHeader(file)) return file
    const blob = await (typeof Worker === 'undefined'
      ? compressJpegOnMainThread(file)
      : compressJpegInWorker(file).catch(() => compressJpegOnMainThread(file)))

    if (!blob || blob.type !== 'image/jpeg' || blob.size >= file.size) return file
    const name = file.name.replace(/\.[^/.]+$/, '') || 'image'
    return new File([blob], `${name}-compressed.jpg`, { type: blob.type, lastModified: file.lastModified })
  } catch {
    // Decode/Canvas failures must not prevent the original file from uploading.
    return file
  }
}
