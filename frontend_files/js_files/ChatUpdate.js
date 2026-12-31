import { send_query, retreive_messages } from './BackendInteface.js'
import { load_sessions, save_sessions, load_file, save_file, delete_file } from './store.js'
import { render_sidebar, toggle_sidebar, close_drawer } from './Sidebar.js'
import { $, element, icon_button, toast, copy_text } from './ui.js'

const chat_section = $('.chat-section')
const messages_box = $('.messages')
const prompt_input = $('.prompt-input')
const send_button = $('.send-button')
const file_input = $('.uploaded-file')
const model_select = $('.language-model')

let sessions = load_sessions()
let active_id = null        // null = a new chat that has no messages yet
let draft_file = null       // PDF chosen before the chat exists
const file_cache = new Map()
const pending = new Map()   // session id -> AbortController

const current = () => sessions.find((s) => s.id === active_id)
const current_file = () => (active_id ? file_cache.get(active_id) : draft_file)

function persist() {
    if (!save_sessions(sessions)) toast('Browser storage is full or blocked. Download chats you want to keep.')
    render_sidebar(sessions, active_id, actions)
}

/* ---------- rendering ---------- */
function markdown(text) {
    const box = element('div', { dir: 'auto' })
    if (window.marked && window.DOMPurify) {
        box.innerHTML = DOMPurify.sanitize(marked.parse(text, { breaks: true }), { FORBID_TAGS: ['img', 'style', 'form', 'input'] })
        box.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer' })
    } else {
        box.style.whiteSpace = 'pre-wrap'
        box.textContent = text
    }
    return box
}

function speak(text) {
    if (speechSynthesis.speaking) return speechSynthesis.cancel()
    speechSynthesis.speak(new SpeechSynthesisUtterance(text))
}

function message_node(message, is_last) {
    const user = message.role === 'user'
    const bubble = element('div', { className: 'bubble' })
    if (user) { bubble.textContent = message.content; bubble.dir = 'auto' }
    else bubble.append(markdown(message.content))

    const bar = element('div', { className: 'msg-actions' }, icon_button('fa-copy', 'Copy', () => copy_text(message.content)))
    if (user) {
        bar.append(icon_button('fa-pencil', 'Edit and ask again', () => set_prompt(message.content)))
    } else {
        if ('speechSynthesis' in window) bar.append(icon_button('fa-volume-high', 'Read aloud or stop', () => speak(bubble.innerText)))
        if (is_last) bar.append(icon_button('fa-rotate-right', 'Try again', retry))
    }
    if (navigator.share) {
        bar.append(icon_button('fa-arrow-up-from-bracket', 'Share', () => navigator.share({ text: message.content }).catch(() => {})))
    }
    return element('article', { className: `message ${user ? 'user' : 'assistant'}${message.failed ? ' failed' : ''}` }, bubble, bar)
}

function render() {
    const session = current()
    const messages = session?.messages ?? []
    const busy = pending.has(active_id)

    $('.welcome').hidden = messages.length > 0
    $('.quick-tools').hidden = messages.length === 0
    $('.chat-title').textContent = session?.title ?? 'New chat'
    $('.export-chat').hidden = messages.length === 0

    messages_box.replaceChildren(...messages.map((m, i) => message_node(m, i === messages.length - 1 && !busy)))
    if (busy) {
        const dots = element('div', { className: 'typing' }, element('i'), element('i'), element('i'))
        dots.setAttribute('aria-label', 'Thinking')
        messages_box.append(element('article', { className: 'message assistant' }, element('div', { className: 'bubble' }, dots)))
    }
    render_file()
    update_send()
}

function render_file() {
    const file = current_file()
    $('.doc-chip').hidden = !file
    $('.doc-name').textContent = file?.name ?? ''
    $('.drop-title').textContent = file ? file.name : 'Choose a PDF'
    $('.drop-hint').textContent = file ? 'Ready. Ask a question or pick a study tool.' : 'or drag it anywhere onto this page'
    $('.welcome').classList.toggle('has-file', Boolean(file))
}

function update_send() {
    const busy = pending.has(active_id)
    send_button.classList.toggle('stop', busy)
    send_button.disabled = !busy && !prompt_input.value.trim()
    send_button.title = busy ? 'Stop waiting' : 'Send (Enter)'
    send_button.setAttribute('aria-label', send_button.title)
    send_button.firstElementChild.className = `fa-solid ${busy ? 'fa-stop' : 'fa-arrow-up'}`
}

const scroll_to_end = () => { chat_section.scrollTop = messages_box.childElementCount ? chat_section.scrollHeight : 0 }

/* ---------- files ---------- */
export async function attach_file(file) {
    if (!file) return
    if (!/\.pdf$/i.test(file.name)) return toast('Only PDF files are supported. Choose a .pdf file.')
    if (active_id) {
        file_cache.set(active_id, file)
        await save_file(active_id, file)
    } else {
        draft_file = file
    }
    render_file()
    toast(`Attached ${file.name}`)
}

function ask_for_file() {
    if (current()?.messages.length) {
        toast('Attach the PDF for this chat first.', 'Choose PDF', () => file_input.click())
        return
    }
    toast('Attach a PDF first.')
    const welcome = $('.welcome')
    welcome.classList.remove('nudge'); void welcome.offsetWidth; welcome.classList.add('nudge')
}

/* ---------- sending ---------- */
export function set_prompt(text) {
    prompt_input.value = text
    prompt_input.dispatchEvent(new Event('input'))
    prompt_input.focus()
}

export function ask(user_query) {
    if (pending.has(active_id)) return toast('Wait for the current answer, or stop it.')
    const file = current_file()
    if (!file) {
        set_prompt(user_query); 
        return ask_for_file(); 
    }

    let session = current()
    if (!session) {
        const title = user_query.length > 40 ? `${user_query.slice(0, 40).trim()}…` : user_query
        // Unique ids keep the backend's memory from mixing chats across reloads.
        session = { id: `session-${Date.now().toString(36)}`, title, color: sessions.length, pinned: false, updated: Date.now(), messages: [] }
        sessions.push(session)
        active_id = session.id
        file_cache.set(session.id, file)
        save_file(session.id, file)
        draft_file = null
    }
    session.messages.push({ role: 'user', content: user_query })
    set_prompt('')
    get_response(session, user_query, file)
}

async function get_response(session, user_query, file) {
    const controller = new AbortController()
    pending.set(session.id, controller)
    session.updated = Date.now()
    persist(); render(); scroll_to_end()

    let reply
    try {
        const content = await send_query(user_query, session.id, file, { model: model_select.value, signal: controller.signal })
        reply = { role: 'assistant', content }
    } catch (error) {
        const content = error.name === 'AbortError' ? 'Stopped. The server may still finish this answer.'
            : error instanceof TypeError ? 'Can’t reach the backend at 127.0.0.1:8000. Check that it is running and allows requests from this page (CORS), then try again.'
            : error.message
        reply = { role: 'assistant', content, failed: true }
    }
    pending.delete(session.id)
    if (!sessions.includes(session)) return // deleted while waiting
    session.messages.push(reply)
    session.updated = Date.now()
    persist()
    if (session.id === active_id) { render(); scroll_to_end() }
    else toast(`Answer ready in “${session.title}”`, 'Open', () => actions.open(session.id))
}

function retry() {
    const session = current()
    const file = current_file()
    if (!file) return ask_for_file()
    const question = session.messages.findLast((m) => m.role === 'user')
    if (!question) return
    session.messages.splice(session.messages.lastIndexOf(question) + 1)
    get_response(session, question.content, file)
}

/* ---------- chats ---------- */
export function new_chat() {
    active_id = null
    draft_file = null
    file_input.value = ''
    close_drawer()
    persist(); render(); scroll_to_end()
    prompt_input.focus()
}

const actions = {
    async open(id) {
        active_id = id
        persist(); render(); scroll_to_end()
        if (!file_cache.has(id)) {
            const file = await load_file(id)
            if (file) file_cache.set(id, file)
            if (active_id === id) render_file()
        }
        // A reload can lose an answer that was still on its way; ask the server for it.
        const session = current()
        if (session?.id === id && !pending.has(id) && session.messages.at(-1)?.role === 'user') {
            const remote = await retreive_messages(id).catch(() => [])
            if (remote.length >= session.messages.length && remote.at(-1).role === 'assistant') {
                session.messages = remote.map(({ role, content }) => ({ role, content }))
                persist()
                if (active_id === id) render()
            }
        }
    },
    rename(id, title) {
        const session = sessions.find((s) => s.id === id)
        if (session && title) session.title = title
        persist(); render()
    },
    pin(id) {
        const session = sessions.find((s) => s.id === id)
        session.pinned = !session.pinned
        persist()
    },
    remove(id) {
        const session = sessions.find((s) => s.id === id)
        pending.get(id)?.abort()
        sessions = sessions.filter((s) => s !== session)
        if (active_id === id) new_chat()
        else persist()
        // Keep the PDF until the undo window has passed.
        const cleanup = setTimeout(() => delete_file(id), 8000)
        toast(`Deleted “${session.title}”`, 'Undo', () => {
            clearTimeout(cleanup)
            sessions.push(session)
            persist()
        })
    },
}

function export_chat() {
    const session = current()
    if (!session) return
    const body = session.messages.map((m) => `## ${m.role === 'user' ? 'You' : 'StudyGPT'}\n\n${m.content}`).join('\n\n')
    const url = URL.createObjectURL(new Blob([`# ${session.title}\n\n${body}\n`], { type: 'text/markdown' }))
    element('a', { href: url, download: `${session.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'chat'}.md` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* ---------- events ---------- */
$('.new-session-button').addEventListener('click', new_chat)
$('.export-chat').addEventListener('click', export_chat)
$('.search-input').addEventListener('input', () => render_sidebar(sessions, active_id, actions))
document.querySelectorAll('.upload-file-primary, .upload-file-secondary, .doc-chip').forEach((button) => {
    button.addEventListener('click', () => file_input.click())
})
file_input.addEventListener('change', () => { attach_file(file_input.files[0]); file_input.value = '' })

let drag_depth = 0
const has_files = (e) => e.dataTransfer?.types.includes('Files')
window.addEventListener('dragenter', (e) => { if (has_files(e)) { drag_depth++; document.body.classList.add('dragging') } })
window.addEventListener('dragleave', (e) => { if (has_files(e) && --drag_depth <= 0) document.body.classList.remove('dragging') })
window.addEventListener('dragover', (e) => { if (has_files(e)) e.preventDefault() })
window.addEventListener('drop', (e) => {
    if (!has_files(e)) return
    e.preventDefault()
    drag_depth = 0
    document.body.classList.remove('dragging')
    attach_file(e.dataTransfer.files[0])
})

prompt_input.addEventListener('input', () => {
    prompt_input.style.height = 'auto'
    prompt_input.style.height = `${prompt_input.scrollHeight}px`
    update_send()
})
prompt_input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault()
        const query = prompt_input.value.trim()
        if (query) ask(query)
    }
})
send_button.addEventListener('click', () => {
    if (pending.has(active_id)) return pending.get(active_id).abort()
    const query = prompt_input.value.trim()
    if (query) ask(query)
})

const scroll_button = $('.scroll-down')
chat_section.addEventListener('scroll', () => {
    scroll_button.hidden = !messages_box.childElementCount
        || chat_section.scrollHeight - chat_section.scrollTop - chat_section.clientHeight < 120
})
scroll_button.addEventListener('click', scroll_to_end)

window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.code === 'KeyK') {
        e.preventDefault()
        if (matchMedia('(max-width: 800px)').matches) document.body.classList.add('drawer-open')
        else document.body.classList.remove('collapsed')
        setTimeout(() => $('.search-input').focus(), 50)
    } else if (mod && e.code === 'KeyB') {
        e.preventDefault(); toggle_sidebar()
    } else if (e.altKey && e.code === 'KeyN') {
        e.preventDefault(); new_chat()
    } else if (e.key === 'Escape') {
        close_drawer()
    }
})

$('.clear-all').addEventListener('click', () => {
    if (!sessions.length) return toast('There are no chats to delete.')
    if (!confirm('Delete all chats and their saved PDFs? This cannot be undone.')) return
    pending.forEach((controller) => controller.abort())
    sessions.forEach((s) => delete_file(s.id))
    sessions = []
    file_cache.clear()
    new_chat()
})

try {
    const saved = localStorage.getItem('studygpt.model')
    if (saved) model_select.value = saved
} catch {}
model_select.addEventListener('change', () => {
    try { localStorage.setItem('studygpt.model', model_select.value) } catch {}
})

persist()
render()
