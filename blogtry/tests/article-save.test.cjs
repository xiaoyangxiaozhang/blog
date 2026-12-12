const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const vue = require('vue')

const source = fs.readFileSync(path.join(__dirname, '../src/views/article/ArticleForm.vue'), 'utf8')
const script = source.split('<script setup lang="ts">')[1].split('</script>')[0]
const code = ts.transpileModule(script + '\nexport {formData,handleSave,hasFormChanged,save,syncBackup,articleId,onlineImageUrl}', {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText

async function fixture({ article, answers = [], drafts = new Map(), userId = 1, onWrite, unavailable } = {}) {
  let init, leave, dispose
  const calls = [], messages = [], confirms = [], timers = new Map()
  const api = { ...article }
  async function write(method, id, data) {
    calls.push({ method, id, data })
    await onWrite?.()
    Object.assign(api, data, { id })
    return api
  }
  const modules = {
    vue: { ...vue, onMounted(fn) { init = fn }, onUnmounted(fn) { dispose = fn } },
    'vue-router': {
      onBeforeRouteLeave(fn) { leave = fn },
      useRoute: () => ({ name: article ? 'ArticleEdit' : 'ArticleCreate', params: { id: article?.id } }),
      useRouter: () => ({ push(url) { calls.push({ method: 'push', url }) } })
    },
    'element-plus': {
      ElMessage: Object.fromEntries(['error','success','info','warning'].map(key => [key, text => messages.push({ key, text })])),
      ElMessageBox: {
        async confirm(...args) {
          confirms.push(args)
          const action = answers.shift() || 'close'
          if (action !== 'confirm') throw action
        }
      }
    },
    '@/stores/article': {
      useArticleStore: () => ({
        async fetchCategories() {}, async fetchTags() {},
        addArticle: payload => write('POST', 42, payload),
        updateArticleById: (id, payload) => write('PUT', id, payload)
      })
    },
    '@/stores/auth': { useAuthStore: () => ({ currentUser: { id: userId } }) },
    '@/api/sysconfig': { async getSettingGroup() { return {} } },
    '@/api/article': { async getArticle(id) { return { title: 'server', content: 'server', ...api, id } } },
    '@/utils/date': { parseBackendDate: date => date ? new Date(date) : null, formatForBackend: date => date?.toISOString() || '' },
    '@vueuse/core': { useMediaQuery: () => vue.ref(false) },
    '@/composables/useAutoLocation': { useAutoLocation: () => ({ async wait() {}, async fill() {} }) },
    './draftBackup': {
      useDraftBackup: (user, id) => ({
        async read() { if (unavailable) throw new Error('unavailable'); return structuredClone(drafts.get(user + ':' + id)) },
        async write(value) { if (value) drafts.set(user + ':' + id, structuredClone(value)); else drafts.delete(user + ':' + id) }
      })
    }
  }
  const exports = {}
  const scope = vue.effectScope()
  const events = { addEventListener() {}, removeEventListener() {} }
  scope.run(() => vm.runInNewContext(code, {
    exports, require: name => modules[name] || {}, document: events, window: events, URL, console, Date,
    setTimeout(fn, ms) { timers.set(ms, fn); return ms },
    clearTimeout(ms) { timers.delete(ms) }
  }))
  await init()
  await vue.nextTick()
  return { ...exports, calls, messages, confirms, leave, timers, drafts, close() { dispose(); scope.stop() } }
}

test('new article is created once, then manually and automatically updated under the same ID', async () => {
  const f = await fixture()
  Object.assign(f.formData, { title: 'Title', content: 'v1', ai_summary: 'AI' })
  await f.handleSave(false)
  assert.equal(f.hasFormChanged(), false)
  f.formData.content = 'v2'
  await f.handleSave(false)
  f.formData.content = 'v3'
  await vue.nextTick()
  assert.ok(f.timers.has(30000))
  assert.equal(await f.leave(), true)
  assert.deepEqual(f.calls.map(c => [c.method,c.id,c.data.content,c.data.ai_summary]), [
    ['POST',42,'v1','AI'], ['PUT',42,'v2','AI'], ['PUT',42,'v3','AI']
  ])
  assert.equal(f.drafts.size, 0)
  f.close()
})

test('manual save waits for an in-flight draft and submits the latest changes with the resulting ID', async () => {
  const gate = Promise.withResolvers()
  const f = await fixture({ onWrite: () => gate.promise })
  Object.assign(f.formData, { title: 'Title', content: 'v1', tag_ids: [1] })
  const automatic = f.save(false)
  await new Promise(setImmediate)
  f.formData.tag_ids.push(2)
  f.formData.content = 'v2'
  const manual = f.handleSave(false)
  await new Promise(setImmediate)
  assert.equal(f.calls.length, 1)
  gate.resolve()
  await Promise.all([automatic, manual])
  assert.deepEqual(f.calls.map(c => [c.method,c.id,c.data.content,[...c.data.tag_ids]]), [
    ['POST',42,'v1',[1]], ['PUT',42,'v2',[1,2]]
  ])
  assert.equal(f.hasFormChanged(), false)
  f.close()
})

test('edits made during a request remain dirty and prevent the drawer from redirecting', async () => {
  const gate = Promise.withResolvers()
  const f = await fixture({ onWrite: () => gate.promise })
  Object.assign(f.formData, { title: 'Title', content: 'v1', tag_ids: [5] })
  const saving = f.handleSave()
  await new Promise(setImmediate)
  f.formData.tag_ids.push(9)
  gate.resolve()
  await saving
  assert.equal(f.hasFormChanged(), true)
  assert.equal(f.calls.length, 1)
  assert.equal(f.drafts.size, 1)
  assert.equal(await f.leave(), true)
  assert.equal(f.calls[1].method, 'PUT')
  f.close()
})

test('failed draft and published saves block navigation and never show a success toast', async () => {
  for (const article of [undefined, { id: 5, is_publish: true }]) {
    const f = await fixture({ article, answers: ['confirm'], onWrite() { throw new Error('offline') } })
    Object.assign(f.formData, { title: 'Title', content: 'unsaved' })
    assert.equal(await f.leave(), false)
    assert.equal(f.hasFormChanged(), true)
    assert.equal(f.calls.length, 1)
    assert.ok(f.messages.every(m => m.key !== 'info' && m.key !== 'success'))
    f.close()
  }
})

test('pending publication requires explicit confirmation, subsequent edits are protected', async () => {
  const f = await fixture({ answers: ['close','confirm','close'] })
  Object.assign(f.formData, { title: 'Title', content: 'v1', is_publish: true })
  await vue.nextTick()
  assert.equal(f.timers.has(30000), false)
  assert.equal(await f.leave(), false)
  assert.equal(f.calls.length, 0)
  assert.equal(f.confirms[0][2].confirmButtonText, '发布并退出')
  assert.equal(await f.leave(), true)
  f.formData.content = 'v2'
  assert.equal(await f.leave(), false)
  assert.equal(f.calls.length, 1)
  f.close()
})

test('title-only draft is kept on device, discard clears it without submitting empty content', async () => {
  const f = await fixture({ answers: ['confirm','cancel'] })
  f.formData.title = 'title only'
  await f.syncBackup()
  assert.equal(f.drafts.size, 1)
  assert.equal(await f.leave(), false)
  assert.equal(await f.leave(), true)
  assert.equal(f.drafts.size, 0)
  assert.equal(f.calls.length, 0)
  f.close()
})

test('restoring locally edited text respects owner, article ID and manual confirmation', async () => {
  const origin = await fixture()
  Object.assign(origin.formData, { title: 'Title', content: 'v1' })
  await origin.handleSave(false)
  origin.formData.content = 'local v2'
  await origin.syncBackup()
  origin.close()
  const drafts = origin.drafts
  const other = await fixture({ drafts, userId: 2 })
  assert.equal(other.confirms.length, 0)
  other.close()
  const restored = await fixture({ drafts, answers: ['confirm','close'] })
  assert.equal(restored.formData.content, 'local v2')
  assert.equal(restored.timers.has(30000), false)
  assert.equal(await restored.leave(), false)
  assert.equal(restored.calls.length, 0)
  await restored.handleSave(false)
  assert.equal(restored.calls[0].method, 'PUT')
  assert.equal(restored.calls[0].id, 42)
  assert.equal(drafts.size, 0)
  restored.close()
})

test('unavailable local storage does not block manual saves', async () => {
  const f = await fixture({ unavailable: true })
  Object.assign(f.formData, { title: 'Title', content: 'text' })
  await f.handleSave(false)
  assert.equal(f.calls[0].method, 'POST')
  assert.equal(f.hasFormChanged(), false)
  f.close()
})

test('preserves Markdown whitespace and cancels an obsolete autosave after manual save', async () => {
  const f = await fixture()
  const markdown = '    first code line\n    second code line  \n'
  Object.assign(f.formData, { title: 'Indented', content: markdown })
  await vue.nextTick()
  assert.ok(f.timers.has(30000))
  await f.handleSave(false)
  assert.equal(f.calls[0].data.content, markdown)
  assert.equal(f.timers.has(30000), false)
  assert.equal(f.hasFormChanged(), false)
  f.close()
})

test('undo followed immediately by leaving removes the obsolete backup', async () => {
  const f = await fixture({ article: { id: 34, title: 'Title', content: 'v1' } })
  f.formData.content = 'v2'
  await vue.nextTick()
  await f.syncBackup()
  assert.equal(f.drafts.size, 1)
  f.formData.content = 'v1'
  await vue.nextTick()
  assert.equal(await f.leave(), true)
  assert.equal(f.drafts.size, 0)
  assert.equal(f.calls.length, 0)
  f.close()
})
