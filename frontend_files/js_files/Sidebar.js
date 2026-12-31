import { $, element, icon_button } from './ui.js'

const TABS = ['#ffe14d', '#ff5c9a', '#3fd9b5', '#5bd0ff']
const list = $('.sessions')
const search = $('.search-input')
const is_phone = matchMedia('(max-width: 800px)')

export function toggle_sidebar() {
    document.body.classList.toggle(is_phone.matches ? 'drawer-open' : 'collapsed')
}
export const close_drawer = () => document.body.classList.remove('drawer-open')

document.querySelectorAll('.sidebar-toggle, .sidebar-open').forEach((b) => b.addEventListener('click', toggle_sidebar))
$('.scrim').addEventListener('click', close_drawer)

function group_of(session) {
    if (session.pinned) return 'Pinned'
    const today = new Date().setHours(0, 0, 0, 0)
    if (session.updated >= today) return 'Today'
    if (session.updated >= today - 6 * 86400000) return 'Past 7 days'
    return 'Older'
}

export function render_sidebar(sessions, active_id, actions) {
    if (list.querySelector('input')) return // don't wipe a rename in progress
    const term = search.value.trim().toLowerCase()
    const matches = sessions
                .filter((s) => !term || s.title.toLowerCase().include(term)
                    || s.messages.some((m) => m.content.toLowerCase().include(term)))
                .sort((a, b) => b.updated - a.updated)

    list.replaceChildren()
    if (!matches.length) {
        list.append(element('p', { className: 'no-chats', textContent: term ? 'No chats match your search.' : 'Your chats will appear here.' }))
        return
    }
    for (const group of ['Pinned', 'Today', 'Past 7 days', 'Older']) {
        const members = matches.filter((s) => group_of(s) === group)
        if (!members.length) continue
        list.append(element('h3', { className: 'group-title', textContent: group }))
        members.forEach((session) => list.append(row(session, session.id === active_id, actions)))
    }
}

function row(session, active, actions) {
    const open = element('button', { type: 'button', className: 'session-open', textContent: session.title, title: session.title, dir: 'auto' })
    open.addEventListener('click', () => { actions.open(session.id); close_drawer() })

    const item = element('div', { className: `session${active ? ' active' : ''}` }, open)
    item.style.setProperty('--tab', TABS[session.color % TABS.length])

    const rename = () => {
        const input = element('input', { value: session.title, maxLength: 80 })
        input.setAttribute('aria-label', 'Chat name')
        let done = false
        const finish = (keep) => {
            if (done) return
            done = true
            input.remove()
            actions.rename(session.id, keep ? input.value.trim() : '')
        }
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') finish(true)
            if (e.key === 'Escape') finish(false)
        })
        input.addEventListener('blur', () => finish(true))
        item.replaceChildren(input)
        input.select()
    }

    item.append(element('div', { className: 'session-actions' },
        icon_button('fa-thumbtack', session.pinned ? 'Unpin chat' : 'Pin chat', () => actions.pin(session.id)),
        icon_button('fa-pen', 'Rename chat', rename),
        icon_button('fa-trash-can', 'Delete chat', () => actions.remove(session.id))))
    return item
}
