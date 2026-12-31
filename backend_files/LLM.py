from langchain_groq import ChatGroq
from langchain.agents import create_agent
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langgraph.checkpoint.sqlite import SqliteSaver
from database import save_message
import dotenv
import hashlib
import sqlite3

dotenv.load_dotenv()
connection = sqlite3.connect(
    './chat_history.db', 
    check_same_thread=False
)
memory = SqliteSaver(connection)
memory.setup()

class Assistant:
    def __init__(self):
        llm = ChatGroq(model='openai/gpt-oss-120b', temperature=.7)
        self.agent = create_agent(
            model=llm,
            tools=[],
            system_prompt="""
                You are a study assistant.
                Answer questions using the provided context when relevant.
                If the context does not contain the answer,
                use your general knowledge and make that distinction clear.
            """,
            checkpointer=memory
        )
        self.text_splitter = RecursiveCharacterTextSplitter.from_tiktoken_encoder(chunk_size=110, chunk_overlap=10)
        embedding_model = HuggingFaceEmbeddings(
            model_name='sentence-transformers/all-MiniLM-L6-v2',
            encode_kwargs={'normalize_embeddings': True}
        )
        self.vectorDB = Chroma(
            collection_name='study_assistant',
            embedding_function=embedding_model,
            persist_directory='./chroma',
            collection_metadata={'hnsw:space': 'cosine'}
        )
    

    def make_chunks(self, docs):
        chunks = self.text_splitter.split_documents(docs)
        chunks_ids = [hashlib.md5(doc.page_content.encode()).hexdigest() for doc in docs]
        if chunks:
            self.vectorDB.add_documents(chunks, ids=chunks_ids)

    
    def chat(self, user_query, source, docs, active_session):
        self.make_chunks(docs)
        similar_chunks = self.vectorDB.similarity_search(user_query, k=2)

        context = ''.join(f'''
            Page: {chunk.metadata('page')}, Content: {chunk.page_content}
        ''' for chunk in similar_chunks)
        
        user_message = f'''
            User query:
            {user_query}

            Relevent excerpts:
            {context}

            Main source:
            {source}
        '''
        save_message(active_session, 'user', user_query)
    
        config = {'configurable': {'thread_id': active_session}}
        response = self.agent.invoke({'messages': HumanMessage(user_message)}, config)

        ai_response = response['messages'][-1].content
        save_message(active_session, 'assistant', ai_response)
        return ai_response