import { getJpegCompressionSize, JPEG_QUALITY, type JpegCompressionResult } from './jpegCompression'

async function decodeJpeg(file: File): Promise<VideoFrame | ImageBitmap> {
  if (typeof ImageDecoder === 'undefined') return createImageBitmap(file)

  let decoder: ImageDecoder | undefined
  try {
    decoder = new ImageDecoder({ data: file.stream(), type: file.type })
    return (await decoder.decode()).image
  } catch {
    return createImageBitmap(file)
  } finally {
    decoder?.close()
  }
}

async function compressJpeg(file: File): Promise<Blob | null> {
  if (typeof OffscreenCanvas === 'undefined') throw new Error('OffscreenCanvas is unavailable')

  const image = await decodeJpeg(file)
  try {
    const dimensions = 'displayWidth' in image
      ? { width: image.displayWidth, height: image.displayHeight }
      : image
    const target = getJpegCompressionSize(file.size, dimensions.width, dimensions.height)
    if (!target) return null

    const canvas = new OffscreenCanvas(target.width, target.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not create a 2D canvas in the worker')

    context.drawImage(image, 0, 0, target.width, target.height)
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY })
  } finally {
    image.close()
  }
}

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    self.postMessage({ blob: await compressJpeg(file) } satisfies JpegCompressionResult)
  } catch {
    self.postMessage({ failed: true } satisfies JpegCompressionResult)
  }
}
