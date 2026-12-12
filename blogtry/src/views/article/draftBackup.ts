const STORE = 'drafts'
let database: Promise<IDBDatabase> | undefined

function openDatabase() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('blog-admin-article-drafts', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        database = undefined
      }
      resolve(db)
    }
    request.onerror = request.onblocked = () => reject(new Error('无法打开本机草稿'))
  })
}

// 每次写入都在同一事务内检查上次读取的版本，防止旧标签页清掉别处的新稿。
export function useDraftBackup<T>(authorId: number | undefined, articleId: number | null) {
  const key = `${authorId}:${articleId ?? 'new'}`
  let version: string | undefined

  const read = async (): Promise<T | undefined> => {
    if (!authorId) return
    const db = await openDatabase()
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key)
      request.onsuccess = () => {
        version = request.result?.version
        resolve(request.result?.value)
      }
      request.onerror = () => reject(request.error)
    })
  }

  const write = async (value?: T) => {
    if (!authorId) return
    const db = await openDatabase()
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite')
      const store = transaction.objectStore(STORE)
      const request = store.get(key)
      let nextVersion: string | undefined
      request.onsuccess = () => {
        if (request.result?.version !== version) {
          transaction.abort()
          return
        }
        if (value) {
          nextVersion = `${Date.now()}-${Math.random()}`
          store.put({ version: nextVersion, value }, key)
        } else {
          store.delete(key)
        }
      }
      transaction.oncomplete = () => {
        version = nextVersion
        resolve()
      }
      transaction.onabort = () => reject(transaction.error)
    })
  }

  return { read, write }
}
