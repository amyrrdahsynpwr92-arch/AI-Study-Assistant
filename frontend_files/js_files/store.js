// Chats live in localStorage; each chat's PDF lives in IndexedDB so it survives a reload.
const KEY = 'studygpt.sessions'

export function load_sessions() {
    try {
        const data = JSON.parse(localStorage.getItem(KEY))
        return Array.isArray(data) ? data : []
    } catch { return [] }
}

export function save_sessions(sessions) {
    try { localStorage.setItem(KEY, JSON.stringify(sessions)); return true }
    catch { return false }
}

let db_promise
function db() {
    db_promise ??= new Promise((resolve, reject) => {
        const request = indexedDB.open('studygpt', 1)
        request.onupgradeneeded = () => request.result.createObjectStore('files')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
    return db_promise
}

async function files(mode, action) {
    try {
        const store = (await db()).transaction('files', mode).objectStore('files')
        return await new Promise((resolve, reject) => {
            const request = action(store)
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
        })
    } catch { return undefined } // storage blocked: files last until reload
}

export const save_file = (id, file) => files('readwrite', (s) => s.put(file, id))
export const load_file = (id) => files('readonly', (s) => s.get(id))
export const delete_file = (id) => files('readwrite', (s) => s.delete(id))
