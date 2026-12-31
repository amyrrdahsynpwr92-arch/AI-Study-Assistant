export const $ = (selector) => document.querySelector(selector)

export function element(tag, props = {}, ...children){
    const node = Object.assign(document.createElement(tag), props) // Object.assign(target, source)
    node.append(...children)
    return node
}
 

export function icon_button(icon, label, on_click) {
    const button = element('button', { type: 'button', className: 'icon-btn', title: label },
        element('i', { className: `fa-solid ${icon}` }))
    button.setAttribute('aria-label', label)
    button.addEventListener('click', on_click)
    return button
}

export function toast(message, action_label, action){
    const node = element('div', {className: 'toast'}, element('span', {textContent: message}))
    if(action){
        const button = element('button', {type: 'button', textContent: action_label})
        button.addEventListener('click', () => {action(); node.remove()})
        node.append(button)
    }
    $('.toasts').append(node)
    setTimeout(() => node.remove(), action ? 7000 : 3500);
}


export async function copy_text(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied') }
    catch { toast('Copy failed. Select the text and copy it manually.') }
}
