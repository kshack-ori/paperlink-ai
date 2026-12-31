from pathlib import Path
import chromadb


# Create persistent vector database
CHROMA_DB_PATH = Path(__file__).resolve().parents[1] / "chroma_db"

client = chromadb.PersistentClient(
    path=str(CHROMA_DB_PATH)
)


def get_collection(workspace_id: int):
    """
    Get or create a separate collection
    for each workspace.
    """

    collection_name = f"workspace_{workspace_id}"

    collection = client.get_or_create_collection(
        name=collection_name,
        metadata={"hnsw:space": "cosine"}
    )

    return collection


def store_chunks(
    workspace_id: int,
    chunks: list[dict],
    embeddings: list[list[float]],
    material_id: int,
    channel_id: int | None = None,
    filename: str | None = None
):
    """
    Store text chunks and embeddings with metadata.
    """

    if len(chunks) != len(embeddings):
        raise ValueError(
            "Chunks and embeddings must have the same length."
        )

    if not chunks:
        return

    collection = get_collection(workspace_id)

    metadatas = []

    for chunk in chunks:
        metadata = {
            "workspace_id": workspace_id,
            "material_id": material_id,
            "page_number": chunk["page_number"],
            "chunk_id": chunk["chunk_id"]
        }

        if channel_id is not None:
            metadata["channel_id"] = channel_id

        if filename is not None:
            metadata["filename"] = filename

        metadatas.append(metadata)

    collection.upsert(
        ids=[
            f"material_{material_id}_chunk_{chunk['chunk_id']}"
            for chunk in chunks
        ],
        documents=[
            chunk["text"] for chunk in chunks
        ],
        embeddings=embeddings,
        metadatas=metadatas
    )


def search_chunks(
    workspace_id: int,
    query_embedding: list[float],
    top_k: int = 3,
    material_ids: list[int] | None = None,
    channel_id: int | None = None
):
    """
    Find relevant chunks from a workspace.
    Optionally restrict search to selected materials
    and a specific channel.
    """

    if top_k <= 0:
        raise ValueError(
            "top_k must be greater than zero."
        )

    collection = get_collection(workspace_id)

    # Explicitly empty material list means no results.
    if material_ids is not None and not material_ids:
        return []

    conditions = []

    if material_ids is not None:
        conditions.append({
            "material_id": {
                "$in": material_ids
            }
        })

    if channel_id is not None:
        conditions.append({
            "channel_id": channel_id
        })

    # Build ChromaDB filter.
    where = None

    if len(conditions) == 1:
        where = conditions[0]

    elif len(conditions) > 1:
        where = {
            "$and": conditions
        }

    # Count matching chunks.
    matching_results = collection.get(
        where=where,
        include=["metadatas"]
    )

    matching_count = len(
        matching_results["ids"]
    )

    if matching_count == 0:
        return []

    # Retrieve only matching chunks.
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=min(top_k, matching_count),
        where=where,
        include=[
            "documents",
            "metadatas",
            "distances"
        ]
    )

    return results
