from fastapi import FastAPI, UploadFile, File, Form
from LLM import Assistant
from ExtractSource import exctract_source, make_documents
from database import create_database, get_messages

create_database()
app = FastAPI()
assistant = Assistant()

@app.post('/ask')
async def ReceiveQuery(
    file_object: UploadFile = File,
    user_query: str = Form,
    active_session: str = Form 
):
    source = exctract_source(file_object)
    docs = make_documents(file_object)
    response = assistant.chat(user_query, source, docs, active_session)
    return {'response': response}

@app.get('/sessions/{session_id}/messages')
async def get_session_messages(session_id: str):
    messages = get_messages(session_id)
    return {
        'session_id': session_id,
        'messages': messages
    }

if __name__ == "__main__":
    app.run(host='127.0.0.1', port=8000, debug=True)