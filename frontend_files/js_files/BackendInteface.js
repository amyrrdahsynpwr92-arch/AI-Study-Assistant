const API_URL = 'http://127.0.0.1:8000'

export async function send_query(user_query, active_session, uploaded_file, { model, signal } = {}) {
    const formData = new FormData();
    formData.append('file_object', uploaded_file)
    formData.append('user_query', user_query)
    formData.append('active_session', active_session)
    if (model) formData.append('model', model) // ignored by the backend until it reads it

    const response = await fetch(`${API_URL}/ask`, { method: 'POST', body: formData, signal });
    if (!response.ok) {
        throw new Error(`The server returned an error (${response.status}). Check the backend terminal for details.`)
    }
    const result = await response.json();
    if (typeof result.response !== 'string') {
        throw new Error('The server replied without an answer.')
    }
    return result.response;
}

export async function retreive_messages(session_id) {
    const response = await fetch(`${API_URL}/sessions/${encodeURIComponent(session_id)}/messages`)
    if (!response.ok) return []
    const data = await response.json();
    return Array.isArray(data.messages) ? data.messages : []
}
