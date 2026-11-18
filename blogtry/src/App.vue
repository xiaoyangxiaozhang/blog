<template>
  <router-view />
</template>
<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { refreshSiteLogo, useSiteLogo } from '@/composables/useSiteLogo'

const logoUrl = useSiteLogo()

watch(logoUrl, (url) => {
  const icon = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')
  if (!icon) return
  icon.href = url
  if (/\.svg(?:$|[?#])/i.test(url)) icon.type = 'image/svg+xml'
  else icon.removeAttribute('type')
}, { immediate: true })

onMounted(() => { void refreshSiteLogo() })
</script>

<style>
#app {
  width: 100%;
  height: 100vh;
}
</style>
