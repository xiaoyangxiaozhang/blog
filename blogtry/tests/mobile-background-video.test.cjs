const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const vue = require('vue')
const compile = require('./compile-setup.cjs')

const video = {}
vm.runInNewContext(compile('utils/backgroundVideo.ts'), { exports: video, URL, TextEncoder })
const component = compile('views/setting/Setting.vue', 'loadBlogConfigs,blogForm,blogTabRef,handleSave')

test('mobile background accepts video files and video URLs only', () => {
  for (const src of ['/a.mp4', '/b.MOV?v=1', 'https://cdn.test/a.webm#t=0', 'http://cdn.test/a.ogg', '/b.m4v']) {
    assert.ok(video.isBackgroundVideoUrl(src), src)
  }
  for (const src of ['/a.jpg', '/b.jpg?x=.mp4', '//cdn.test/a.mov', 'https:///file.mp4', '/' + '字'.repeat(682) + '.mp4', 'javascript:/a.mp4', 'https://user@cdn.test/a.mp4']) {
    assert.equal(video.isBackgroundVideoUrl(src), false, src)
  }
  assert.ok(video.isMobileVideoFile({ name: 'a.MP4', type: 'video/mp4' }))
  assert.ok(video.isMobileVideoFile({ name: 'a.mov', type: '' }))
  assert.equal(video.isMobileVideoFile({ name: 'a.mp4', type: 'image/jpeg' }), false)
  assert.equal(video.isMobileVideoFile({ name: 'a.jpg', type: 'video/mp4' }), false)
})

test('legacy config, editing a URL, reset, local replacement and clearing leave the default intact', async () => {
  const settings = { 'blog.background_image': '/desktop.mp4' }
  const key = 'blog.mobile_background_video'
  const writes = [], warnings = [], api = {}
  const modules = {
    vue: { ...vue, onMounted() {} },
    'vue-router': { useRoute: () => ({ query: { tab: 'blog' } }) },
    'element-plus': { ElMessage: { success() {}, warning: msg => warnings.push(msg), error: assert.fail } },
    '@/api/sysconfig': {
      getSettingGroup: async () => settings,
      updateSettingGroup(group, payload) {
        if (group === 'blog') {
          writes.push(payload)
          Object.assign(settings, payload)
        }
      }
    },
    '@/api/chatbot': { updateChatbotConfig() {} },
    '@/utils/backgroundVideo': video,
    '@/stores/auth': { useAuthStore: () => ({ isSuperAdmin: () => true }) },
    '@/composables/useSiteLogo': { setSiteLogo() {} }
  }
  vm.runInNewContext(component, { exports: api, require: name => modules[name] || {}, console })
  let pending = false
  api.blogTabRef.value = { mobileVideoUploaderRef: {
    clearPendingFile() { pending = false },
    getPendingCount: () => Number(pending),
    async uploadPendingFile() { pending = false; return '/local.mp4' }
  } }
  await api.loadBlogConfigs()
  const form = api.blogForm.value
  assert.equal(form.mobile_background_video, '')
  form.mobile_background_video = '/wrong.jpg'
  await api.handleSave()
  assert.equal(writes.length, 0)
  assert.match(warnings[0], /手机背景视频/)
  form.mobile_background_video = ' /manual.mp4?v=1 '
  await api.handleSave()
  pending = true
  await api.loadBlogConfigs()
  assert.equal(pending, false)
  assert.equal(form.mobile_background_video, '/manual.mp4?v=1')
  pending = true
  await api.handleSave()
  form.mobile_background_video = ''
  await api.handleSave()
  assert.deepEqual(writes.map(payload => payload[key]), ['/manual.mp4?v=1', '/local.mp4', ''])
  assert.ok(writes.every(payload => payload['blog.background_image'] === '/desktop.mp4'))
})
