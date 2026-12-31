// Study helpers: one-click study prompts, focus timer, voice input and theme.
import { ask } from './ChatUpdate.js'
import { $, element, toast } from './ui.js'

const TOOLS = [
    { name: 'Summarize', icon: 'fa-list-ul', tone: '#ffe14d', prompt: 'Summarize this document in clear bullet points, grouped by topic.' },
    { name: 'Quiz me', icon: 'fa-circle-question', tone: '#ff9cc2', prompt: 'Quiz me on this document. Ask 5 questions one at a time and wait for my answer before the next.' },
    { name: 'Flashcards', icon: 'fa-clone', tone: '#8ff0d8', prompt: 'Make 10 flashcards from this document as a table with a Question column and an Answer column.' },
    { name: 'Explain simply', icon: 'fa-lightbulb', tone: '#a5e4ff', prompt: 'Explain the main ideas of this document in simple language, with an everyday example for each.' },
    { name: 'Key terms', icon: 'fa-highlighter', tone: '#d3c5ff', prompt: 'List the key terms in this document with a one-line definition for each.' },
]

for (const tool of TOOLS) {
    const card = element('button', { type: 'button', className: 'tool-card' },
        element('i', { className: `fa-solid ${tool.icon}` }), element('strong', { textContent: tool.name }))
    card.style.setProperty('--tone', tool.tone)
    const chip = element('button', { type: 'button', className: 'chip' },
        element('i', { className: `fa-solid ${tool.icon}` }), tool.name)
    for (const button of [card, chip]) button.addEventListener('click', () => ask(tool.prompt))
    $('.study-tools').append(card)
    $('.quick-tools').append(chip)
}

/* ---------- focus timer: 25 minutes on, 5 off ---------- */
const LENGTHS = { focus: 25 * 60, break: 5 * 60 }
let mode = 'focus', left = LENGTHS.focus, ends_at = null

function draw_timer() {
    const time = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`
    $('.timer-time').textContent = time
    $('.timer-mode').textContent = mode === 'focus' ? 'Focus session' : 'Break'
    $('.timer-ring').style.setProperty('--progress', 100 * (1 - left / LENGTHS[mode]))
    const label = ends_at ? 'Pause timer' : 'Start timer'
    const start = $('.timer-start')
    start.title = label
    start.setAttribute('aria-label', label)
    start.firstElementChild.className = `fa-solid ${ends_at ? 'fa-pause' : 'fa-play'}`
    document.title = ends_at ? `${time} · StudyGPT` : 'StudyGPT'
}
function set_mode(next) {
    mode = next; left = LENGTHS[next]; ends_at = null
    draw_timer()
}
$('.timer-start').addEventListener('click', () => {
    ends_at = ends_at ? null : Date.now() + left * 1000
    draw_timer()
})
$('.timer-reset').addEventListener('click', () => set_mode(mode))
$('.timer-skip').addEventListener('click', () => set_mode(mode === 'focus' ? 'break' : 'focus'))
setInterval(() => {
    if (!ends_at) return
    left = Math.max(0, Math.round((ends_at - Date.now()) / 1000)) // stays accurate in background tabs
    if (left === 0) {
        toast(mode === 'focus' ? 'Focus session done. Take 5 minutes.' : 'Break over. Back to it.')
        set_mode(mode === 'focus' ? 'break' : 'focus')
    } else draw_timer()
}, 500)

/* ---------- theme ---------- */
const theme_button = $('.theme-toggle')
function draw_theme() {
    const dark = document.documentElement.dataset.theme === 'dark'
    theme_button.querySelector('i').className = `fa-solid ${dark ? 'fa-sun' : 'fa-moon'}`
    theme_button.querySelector('span').textContent = dark ? 'Light mode' : 'Dark mode'
}
theme_button.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('studygpt.theme', next) } catch {}
    draw_theme()
})
draw_theme()

$('.shortcuts-open').addEventListener('click', () => $('.shortcuts').showModal())

/* ---------- voice input (Chrome, Edge, Safari) ---------- */
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
if (Recognition) {
    const button = $('.voice-button')
    const input = $('.prompt-input')
    let recognition = null
    button.hidden = false
    button.addEventListener('click', () => {
        if (recognition) return recognition.stop()
        recognition = new Recognition()
        recognition.lang = navigator.language
        recognition.interimResults = true
        const before = input.value ? `${input.value} ` : ''
        recognition.onresult = (e) => {
            input.value = before + Array.from(e.results, (r) => r[0].transcript).join('')
            input.dispatchEvent(new Event('input'))
        }
        recognition.onerror = () => toast('Dictation didn’t work. Check microphone permission.')
        recognition.onend = () => { recognition = null; button.classList.remove('listening') }
        recognition.start()
        button.classList.add('listening')
    })
}
