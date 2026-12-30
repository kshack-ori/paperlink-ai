
from pathlib import Path

from backend.ai_service.pdf_extractor import extract_text_from_pdf
from backend.ai_service.text_chunker import create_chunks
from backend.ai_service.embedding_model import generate_embeddings
from backend.ai_service.vector_store import store_chunks


def ingest_material(
    material_id: int,
    workspace_id: int,
    channel_id: int,
    file_path: str,
    filename: str | None = None
) -> dict:
    """
    Process an uploaded PDF and store its chunks
    and embeddings in the workspace vector database.

    This function can be called by the backend
    after a PDF upload.
    """

    # Validate the PDF path.
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"Uploaded PDF not found: {file_path}"
        )

    if path.suffix.lower() != ".pdf":
        raise ValueError(
            "Only PDF files are supported."
        )

    # Use the provided filename or actual file name.
    if filename is None:
        filename = path.name

    # Step 1: Extract text from the PDF.
    extracted_pages = extract_text_from_pdf(
        str(path)
    )

    if not extracted_pages:
        return {
            "material_id": material_id,
            "status": "failed",
            "message": "No readable text found in the PDF."
        }

    # Step 2: Create text chunks.
    chunks = create_chunks(
        extracted_pages
    )

    if not chunks:
        return {
            "material_id": material_id,
            "status": "failed",
            "message": "No text chunks were created."
        }

    # Step 3: Generate embeddings.
    embeddings = generate_embeddings(
        [chunk["text"] for chunk in chunks]
    )

    # Step 4: Store chunks in ChromaDB.
    store_chunks(
        workspace_id=workspace_id,
        chunks=chunks,
        embeddings=embeddings,
        material_id=material_id,
        channel_id=channel_id,
        filename=filename
    )

    # Step 5: Return ingestion result.
    return {
        "material_id": material_id,
        "workspace_id": workspace_id,
        "channel_id": channel_id,
        "filename": filename,
        "status": "ready",
        "pages_processed": len(extracted_pages),
        "chunks_created": len(chunks),
        "embeddings_generated": len(embeddings)
    }
