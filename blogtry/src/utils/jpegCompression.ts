export const IMAGE_COMPRESSION_THRESHOLD = 1024 * 1024
export const IMAGE_MAX_DIMENSION = 1920
export const JPEG_QUALITY = 0.9

export type JpegCompressionResult = { blob: Blob | null } | { failed: true }

export function getJpegCompressionSize(fileSize: number, sourceWidth: number, sourceHeight: number) {
  if (!sourceWidth || !sourceHeight) return null

  const longestSide = Math.max(sourceWidth, sourceHeight)
  if (fileSize <= IMAGE_COMPRESSION_THRESHOLD && longestSide <= IMAGE_MAX_DIMENSION) return null

  const scale = Math.min(1, IMAGE_MAX_DIMENSION / longestSide)
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  }
}
