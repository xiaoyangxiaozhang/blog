const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const source = fs.readFileSync(path.join(__dirname, '../src/api/file.ts'), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
})
const chunkSize = 5 * 1024 * 1024
const file = {
  name: 'music.mp3', size: 20 * chunkSize, type: 'audio/mpeg', lastModified: 123,
  slice(start, end) { return { size: end - start } }
}
const storageKey = 'blogtry:chunk-upload:' + encodeURIComponent(`${file.name}:${file.size}:123:music`)
const uploaded = n => Array.from({ length: n }, (_, i) => i)
const status = n => ({ upload_id: 'original', total_chunks: 20, chunk_size: chunkSize, uploaded_chunks: uploaded(n), completed: false })
const done = { completed: true, file: { file_url: '/music.mp3' } }
const httpError = (status, code) => Object.assign(new Error('HTTP error'), { response: { status, data: { code } } })

function fixture(get, put) {
  const ids = new Map([[storageKey, 'original']])
  const timers = [], parts = [], progress = []
  let created = 0
  const request = {
    get,
    post: async () => {
      created++
      return { ...status(0), upload_id: 'new' }
    },
    put: async (url, data, options) => {
      parts.push([url, data.size])
      options.onUploadProgress({ loaded: data.size })
      return put ? put() : url.endsWith('/19') ? done : { completed: false }
    }
  }
  const modules = {
    '@/utils/request': { __esModule: true, default: request },
    '@/utils/imageUpload': { compressImage: async file => file },
    '@/utils/imageUploadPreference': { keepOriginalImages: { value: false } }
  }
  const exports = {}
  vm.runInNewContext(outputText, {
    exports, Blob, require: name => modules[name],
    window: {
      localStorage: { getItem: k => ids.get(k), setItem: (k, v) => ids.set(k, v), removeItem: k => ids.delete(k) },
      setTimeout: (cb, ms) => { timers.push(ms); queueMicrotask(cb) }
    }
  })
  return {
    upload: options => exports.uploadFile(file, 'music', { onProgress: p => progress.push(p), ...options }),
    timers, parts, progress, get created() { return created }, get id() { return ids.get(storageKey) }
  }
}

test('a status timeout resumes the same 100 MiB file at 90 MiB', async () => {
  let calls = 0
  const f = fixture(async url => {
    assert.equal(url, '/admin/files/chunk/original')
    if (!calls++) throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
    return status(18)
  })
  assert.equal(await f.upload(), done.file)
  assert.deepEqual(f.timers, [1000])
  assert.equal(f.created, 0)
  assert.deepEqual(f.parts, [['/admin/files/chunk/original/18', chunkSize], ['/admin/files/chunk/original/19', chunkSize]])
  assert.equal(f.progress[0].percentage, 90)
  assert.equal(f.progress.at(-1).percentage, 100)
  assert.equal(f.id, undefined)
})

test('exhausting retries or a non-task error preserves the original upload ID', async () => {
  for (const [error, expected] of [
    [httpError(503, 500), [1000, 2000, 4000]], [httpError(404, 404), []],
    [httpError(403, 403), []], [httpError(400, 40001), []]
  ]) {
    const f = fixture(async () => { throw error })
    await assert.rejects(f.upload(), e => e === error)
    assert.deepEqual(f.timers, expected)
    assert.equal(f.created, 0)
    assert.equal(f.parts.length, 0)
    assert.equal(f.id, 'original')
  }
})

test('only an explicit missing or expired upload starts a new task', async () => {
  const f = fixture(async () => { throw httpError(404, 40007) })
  await f.upload()
  assert.equal(f.created, 1)
  assert.equal(f.parts.length, 20)
  assert.equal(f.parts[0][0], '/admin/files/chunk/new/0')
  assert.equal(f.id, undefined)
})

test('pending merge can be retried without any more file bytes or double counting', async () => {
  let attempts = 0
  const f = fixture(async () => status(20), () => {
    if (!attempts++) throw new Error('merge failed')
    return done
  })
  await assert.rejects(f.upload({ maxRetries: 0 }), /merge failed/)
  assert.equal(f.id, 'original')
  assert.equal(await f.upload(), done.file)
  assert.equal(f.created, 0)
  assert.deepEqual(f.parts, Array(2).fill(['/admin/files/chunk/original/19', 0]))
  assert.ok(f.progress.every(p => p.loaded === file.size && p.percentage === 100))
  assert.equal(f.id, undefined)
})

test('completed task returns its URL directly, cancellation preserves the resume ID', async () => {
  const f = fixture(async () => done)
  assert.equal(await f.upload(), done.file)
  assert.equal(f.parts.length, 0)
  assert.equal(f.id, undefined)
  const controller = new AbortController()
  const cancelled = fixture(async (_, options) => {
    assert.equal(options.signal, controller.signal)
    controller.abort()
    throw new Error('cancelled')
  })
  await assert.rejects(cancelled.upload({ signal: controller.signal }), { name: 'AbortError' })
  assert.equal(cancelled.id, 'original')
  assert.equal(cancelled.created, 0)
  assert.deepEqual(cancelled.timers, [])
})
