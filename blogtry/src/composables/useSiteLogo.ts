import { readonly, ref } from 'vue'

export const DEFAULT_SITE_LOGO = '/sheep-logo.svg'

const logoUrl = ref(DEFAULT_SITE_LOGO)

export function setSiteLogo(value?: string) {
  logoUrl.value = value?.trim() || DEFAULT_SITE_LOGO
}

export async function refreshSiteLogo() {
  const runtime = window as Window & { __APP_CONFIG__?: { apiUrl?: string } }
  const apiBase = runtime.__APP_CONFIG__?.apiUrl || import.meta.env.VITE_API_URL || 'http://39.106.193.56:8080/api/v1'
  try {
    const response = await fetch(`${apiBase.replace(/\/+$/, '')}/settings/blog`)
    if (!response.ok) return
    const result = await response.json() as { code: number; data?: Record<string, unknown> }
    if (result.code === 0) {
      const value = result.data?.['blog.favicon']
      setSiteLogo(typeof value === 'string' ? value : undefined)
    }
  } catch {
    // Keep the existing icon if the public settings request fails.
  }
}

export function useSiteLogo() {
  return readonly(logoUrl)
}
