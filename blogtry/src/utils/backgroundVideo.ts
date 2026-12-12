// 本地上传只开放文件服务和博客播放器都支持的视频格式。
export const MOBILE_VIDEO_ACCEPT = '.mp4,.webm,.mov'

export const isMobileVideoFile = (file: File) =>
  (!file.type || file.type.startsWith('video/')) &&
  MOBILE_VIDEO_ACCEPT.split(',').some(extension => file.name.toLowerCase().endsWith(extension))

export function isBackgroundVideoUrl(value: string) {
  const src = value.trim()
  if (!/^(?:https?:\/\/[^/]|\/(?!\/))/i.test(src) || /[\\\p{Cc}]/u.test(src)) return false
  if (new TextEncoder().encode(src).length > 2048) return false
  try {
    const url = new URL(src, 'https://blog.invalid')
    return !url.username && !url.password && /\.(mp4|webm|ogg|mov|m4v)$/i.test(url.pathname)
  } catch {
    return false
  }
}
