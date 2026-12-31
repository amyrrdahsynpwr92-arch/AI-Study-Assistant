from pypdf import PdfReader
from langchain_core.documents import Document

def exctract_source(filePath):
    reader = PdfReader(filePath)
    result = ''
    for page in reader.pages:
        result += page.extract_text()
    return result

def make_documents(self, filePath):
    reader = PdfReader(filePath)
    docs = []
    for (i, page) in enumerate(reader.pages):
        doc = Document(
            page_content=page.extract_text(),
            metadata={'source': filePath, 'page': i+1}
        )
        docs.append(doc)
    return docs