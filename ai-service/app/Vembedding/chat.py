import os
import shutil
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import HTTPException, UploadFile
from langchain_community.document_loaders import PyPDFLoader
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
from langchain_qdrant import QdrantVectorStore
from langchain_text_splitters import RecursiveCharacterTextSplitter

from modelconfig import embedding_model as EMBEDDING_MODEL_NAME
from modelconfig import responce_model as RESPONSE_MODEL_NAME

load_dotenv()

GEMINI_API_KEY = os.getenv("GOOGLE_API_KEY") or os.getenv("API_key")
QDRANT_URL = os.getenv("QDRANT_URL")
COLLECTION_NAME = "Rag_Pract"

embedding_model = GoogleGenerativeAIEmbeddings(
    model=EMBEDDING_MODEL_NAME,
    google_api_key=GEMINI_API_KEY,
)

llm = ChatGoogleGenerativeAI(
    model=RESPONSE_MODEL_NAME,
    temperature=0.2,
    google_api_key=GEMINI_API_KEY,
)


def get_vector_store() -> QdrantVectorStore:
    """Connect to the existing Qdrant collection configured via `.env`."""
    if not QDRANT_URL:
        raise HTTPException(
            status_code=500, detail="QDRANT_URL is not configured in .env."
        )
    return QdrantVectorStore.from_existing_collection(
        url=QDRANT_URL,
        collection_name=COLLECTION_NAME,
        embedding=embedding_model,
    )


SYSTEM_PROMPT = """You are a helpful, professional Fitness assistant. 

Your goal is to answer the user's question directly, clearly, and in a natural human-readable format based strictly on the provided Context.

Rules:
1. **Direct Answer:** Jump straight to answering the question. DO NOT start with robotic boilerplate phrases like "Based on the provided documentation..." or "According to the context...".
2. **Formatting:** Use clean Markdown with bullet points, bold key terms.
3. **Accuracy:** Use ONLY facts present in the Context below. If the context does not contain the answer, simply state: "I don't have enough information in the documentation to answer that."
4. **Citations:** Include page number references (e.g., `[Page 6]`) at the end of key facts.

---
Context:
{context}

---
Question:
{question}
"""

prompt = ChatPromptTemplate.from_template(SYSTEM_PROMPT)
chain = prompt | llm | StrOutputParser()

TEMP_DIR = Path(__file__).resolve().parent.parent / "temp"

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc"}


def docs_inp(file: UploadFile) -> Path:
    """Validate and save an uploaded PDF or Word file into `app/temp/`."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename is required.")

    original_name = Path(file.filename).name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only PDF and Word (.doc, .docx) files are allowed.",
        )

    TEMP_DIR.mkdir(parents=True, exist_ok=True)
    dest_path = TEMP_DIR / f"{uuid4().hex}_{original_name}"

    try:
        file.file.seek(0)
        with dest_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as exc:
        dest_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500, detail="Failed to store uploaded file."
        ) from exc

    return dest_path


def _resolve_temp_files(file: Path | str | None) -> list[Path]:
    """Return target file(s) from `TEMP_DIR`, or raise 404 if none are available."""
    if file is not None:
        candidate = Path(file)
        if not candidate.is_file():
            candidate = TEMP_DIR / candidate.name
        if not candidate.is_file():
            raise HTTPException(
                status_code=404,
                detail=f"File not found in temp folder: {Path(file).name}",
            )
        if candidate.suffix.lower() not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail="Only PDF and Word (.doc, .docx) files are allowed.",
            )
        return [candidate]

    if not TEMP_DIR.exists():
        raise HTTPException(
            status_code=404, detail="No files found in temp folder."
        )

    files = sorted(
        path
        for path in TEMP_DIR.iterdir()
        if path.is_file() and path.suffix.lower() in ALLOWED_EXTENSIONS
    )
    if not files:
        raise HTTPException(
            status_code=404, detail="No files found in temp folder."
        )
    return files


def _load_docx(file_path: Path) -> list[Document]:
    """Extract paragraph text from a `.docx` archive without external dependencies."""
    with zipfile.ZipFile(file_path) as archive:
        xml_bytes = archive.read("word/document.xml")

    root = ET.fromstring(xml_bytes)
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paragraphs = []
    for para in root.findall(".//w:p", ns):
        runs = [node.text for node in para.findall(".//w:t", ns) if node.text]
        if runs:
            paragraphs.append("".join(runs))

    text = "\n".join(paragraphs).strip()
    if not text:
        return []
    return [Document(page_content=text, metadata={"source": str(file_path)})]


def _load_documents(file_path: Path) -> list[Document]:
    """Load a PDF or DOCX file from `TEMP_DIR` into LangChain Documents."""
    ext = file_path.suffix.lower()
    if ext == ".pdf":
        return PyPDFLoader(str(file_path)).load()
    if ext == ".docx":
        return _load_docx(file_path)
    raise HTTPException(
        status_code=400,
        detail="Legacy .doc binary format is not supported; please upload .docx or .pdf.",
    )


def vector_chunking_embedding(file: Path | str | None = None) -> dict[str, object]:
    """Chunk file(s) stored in `app/temp/`, embed via Gemini, and store in Qdrant."""
    if not QDRANT_URL:
        raise HTTPException(
            status_code=500, detail="QDRANT_URL is not configured in .env."
        )
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key (GOOGLE_API_KEY or API_key) is not configured in .env.",
        )

    target_files = _resolve_temp_files(file)

    documents: list[Document] = []
    for file_path in target_files:
        documents.extend(_load_documents(file_path))

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1000,
        chunk_overlap=200,
    )
    chunks = splitter.split_documents(documents)
    if not chunks:
        raise HTTPException(
            status_code=400,
            detail="No extractable text found in the temp file(s).",
        )

    QdrantVectorStore.from_documents(
        documents=chunks,
        embedding=embedding_model,
        url=QDRANT_URL,
        collection_name=COLLECTION_NAME,
    )

    for file_path in target_files:
        file_path.unlink(missing_ok=True)

    return {
        "files_processed": [path.name for path in target_files],
        "chunks_stored": len(chunks),
        "collection": COLLECTION_NAME,
    }
