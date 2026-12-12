const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const vue = require('vue')
const compile = require('./compile-setup.cjs')

const music = {}
vm.runInNewContext(compile('utils/musicSources.ts'), { exports: music })
const component = compile('views/setting/components/MusicSettingsTab.vue',
  'load, tracks, add, remove, uploadBatch, save, hasUnsavedTracks, error')

async function fixture(count) {
  const tracks = Array.from({ length: count }, (_, i) => ({
    id: 'song-' + i, title: '曲目' + i, artist: '歌手', src: '/music/' + i + '.mp3', duration: 60
  }))
  const writes = [], uploads = []
  const modules = {
    vue: { ...vue, onMounted() {}, onBeforeUnmount() {} },
    '@/api/sysconfig': {
      async getSettingGroup() { return { 'blog.music_playlist': JSON.stringify(tracks) } },
      async updateSettingGroup(_, payload) { writes.push(JSON.parse(payload['blog.music_playlist'])) }
    },
    '@/utils/musicSources': music,
    '@/utils/mp3Cover': { async readMp3Metadata() { return { duration: 60 } } },
    '@/api/file': { async uploadFile(file) { uploads.push(file.name); return { file_url: '/uploads/' + file.name } } },
    'element-plus': { ElMessage: { info() {}, success() {}, warning() {} } }
  }
  const api = {}
  vm.runInNewContext(component, {
    exports: api, require: name => modules[name] || {}, defineProps: () => ({}), defineExpose() {},
    document: { getElementById() {} }, crypto, URL
  })
  await api.load()
  return { ...api, uploads, writes }
}

test('129 tracks round-trip without loss, and deleting an added track frees a slot', async () => {
  const f = await fixture(129)
  assert.equal(f.tracks.value.length, 129)
  f.add()
  assert.equal(f.tracks.value.length, 130)
  f.remove(f.tracks.value.at(-1).id)
  await f.save()
  assert.deepEqual(f.writes[0].map(t => t.id), Array.from({length: 129}, (_, i) => 'song-' + i))
})

test('import reaches 200, skips new songs at capacity but attaches missing sources', async () => {
  const f = await fixture(199)
  const files = ['新歌.mp3', '超限.mp3', '歌手 - 曲目0_人声.mp3'].map(name => ({ name }))
  await f.uploadBatch({ target: { files } })
  assert.equal(f.tracks.value.length, 200)
  assert.deepEqual(f.uploads, ['新歌.mp3', '歌手 - 曲目0_人声.mp3'])
  assert.match(f.error.value, /最多 200 首，另有 1 首未添加/)
  f.add()
  assert.equal(f.tracks.value.length, 200)
  await f.save()
  assert.equal(f.writes[0].length, 200)
  assert.match(f.writes[0][0].sources.vocal.src, /人声.mp3$/)
  f.remove('song-1')
  assert.equal(f.hasUnsavedTracks.value, true)
  f.add()
  assert.equal(f.tracks.value.length, 200)
})

test('an oversized stored playlist is retained and cannot be silently truncated on save', async () => {
  const f = await fixture(201)
  await f.save()
  assert.equal(f.writes.length, 0)
  assert.equal(f.tracks.value.length, 201)
  assert.match(f.error.value, /移除 1 首/)
  f.remove('song-0')
  await f.save()
  assert.equal(f.writes[0].length, 200)
  assert.equal(f.writes[0].at(-1).id, 'song-200')
})
