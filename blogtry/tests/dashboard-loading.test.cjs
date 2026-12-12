const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const vue = require('vue')
const compile = require('./compile-setup.cjs')

test('charts load independently of summary data and use the profile from routing', async () => {
  const refs = ['trendChartRef', 'pieChartRef', 'tagCloudRef', 'calendarChartRef']
  const component = compile('views/Dashboard.vue', [...refs, 'dashboardData', 'nickName'].join(','))
  const summary = Promise.withResolvers()
  const rendered = [], disposed = [], errors = [], api = {}
  let mount, unmount
  const modules = {
    vue: { ...vue, onMounted(fn) { mount = fn }, onUnmounted(fn) { unmount = fn } },
    '@/stores/auth': { useAuthStore: () => ({ getUserInfo: () => ({ nickname: '本地用户' }) }) },
    '@/utils/date': { getToday() {}, getDaysAgo() {}, generateDateSeries: () => [] },
    '@/api/stats': {
      getDashboardStats: () => summary.promise, getCategoryStats: async () => [], getTagStats: async () => [],
      getArticleContribution: async () => [], getTrendData: async () => []
    },
    echarts: { init: el => ({ setOption: () => rendered.push(el), dispose: () => disposed.push(el) }) }
  }
  vm.runInNewContext(component, {
    exports: api, require: name => modules[name] || {}, console: { log() {}, error: (...args) => errors.push(args) },
    window: { addEventListener() {}, removeEventListener() {}, setTimeout() {}, clearTimeout() {} },
    document: { documentElement: { getAttribute() {} } },
    AbortController, fetch: async () => ({ ok: true, json: async () => ({ hitokoto: '本地' }) })
  })
  refs.forEach(name => { api[name].value = name })
  mount()
  await new Promise(setImmediate)
  assert.deepEqual(errors, [])
  assert.deepEqual(rendered.sort(), [...refs].sort())
  assert.equal(api.nickName.value, '本地用户')
  summary.resolve({ total_views: 129 })
  await new Promise(setImmediate)
  assert.equal(api.dashboardData.value.total_views, 129)
  unmount()
  assert.deepEqual(disposed.sort(), [...refs].sort())
})
