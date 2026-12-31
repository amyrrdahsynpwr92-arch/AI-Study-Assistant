import sqlite3

DB_NAME = 'chat.db'

def create_database():
    connection = sqlite3.connect(DB_NAME)
    cursor = connection.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS messages(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    connection.commit()
    connection.close()

def save_message(session_id: str, role: str, content: str):
    connection = sqlite3.connect(DB_NAME)
    cursor = connection.cursor()
    cursor.execute('''
        INSERT INTO messages(session_id, role, content)
        VALUES(?, ?, ?)
    ''', (session_id, role, content))
    connection.commit() # Finalizing changes of messaegs
    connection.close()

def get_messages(session_id: str):
    connection = sqlite3.connect(DB_NAME)

    # making query results behave like both tuples and dictionaries:
    connection.row_factory = sqlite3.Row
    cursor = connection.cursor()
    cursor.execute('''
        SELECT role, content, created_at
        FROM messages
        WHERE session_id = ?
        ORDER BY id ASC
    ''', (session_id,))
    rows = cursor.fetchall()
    messages = [dict(row) for row in rows]
    
    connection.close()
    return messages