const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

function fixture() {
  const source = fs.readFileSync(path.join(__dirname, '../src/composables/useSiteLogo.ts'), 'utf8')
    .replace('import.meta.env.VITE_API_URL', "'/api/v1/'")
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const exports = {}
  const requests = []
  let response = { code: 0, data: { 'blog.favicon': '' } }
  const context = {
    exports, require,
    window: { __APP_CONFIG__: { apiUrl: 'https://audit.invalid/api/v1/' } },
    fetch: async url => {
      requests.push(url)
      if (response instanceof Error) throw response
      return { ok: true, json: async () => response }
    }
  }
  vm.runInNewContext(code, context)
  return { api: exports, requests, respond: value => { response = value } }
}

test('site logo follows public blog settings and retains the current icon on request failure', async () => {
  const { api, requests, respond } = fixture()
  const logo = api.useSiteLogo()
  assert.equal(logo.value, '/sheep-logo.svg')
  await api.refreshSiteLogo()
  assert.equal(requests[0], 'https://audit.invalid/api/v1/settings/blog')
  assert.equal(logo.value, '/sheep-logo.svg')

  respond({ code: 0, data: { 'blog.favicon': '  https://example.com/custom.png  ' } })
  await api.refreshSiteLogo()
  assert.equal(logo.value, 'https://example.com/custom.png')
  respond(new Error('offline'))
  await api.refreshSiteLogo()
  assert.equal(logo.value, 'https://example.com/custom.png')

  api.setSiteLogo('')
  assert.equal(logo.value, '/sheep-logo.svg')
})
