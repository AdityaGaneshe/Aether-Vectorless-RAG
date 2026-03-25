import io

def parse_file(content: bytes, filename: str) -> str:
    ext = filename.lower().split(".")[-1]
    
    if ext == "txt" or ext == "md":
        return content.decode("utf-8", errors="ignore")
    
    elif ext == "pdf":
        import PyPDF2
        reader = PyPDF2.PdfReader(io.BytesIO(content))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    
    elif ext == "docx":
        from docx import Document
        doc = Document(io.BytesIO(content))
        return "\n".join(p.text for p in doc.paragraphs)
    
    elif ext == "json":
        import json
        data = json.loads(content)
        return json.dumps(data, indent=2)
    
    return content.decode("utf-8", errors="ignore")
