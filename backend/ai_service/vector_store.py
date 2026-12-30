
import chromadb


# Create persistent vector database
client = chromadb.PersistentClient(
    path="backend/chroma_db"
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
    material_id: int
):
    """
    Store text chunks and embeddings.
    """

    if len(chunks) != len(embeddings):
        raise ValueError(
            "Chunks and embeddings must have the same length."
        )

    if not chunks:
        return

    collection = get_collection(workspace_id)

    collection.upsert(
        ids=[
            f"material_{material_id}_chunk_{chunk['chunk_id']}"
            for chunk in chunks
        ],
        documents=[
            chunk["text"] for chunk in chunks
        ],
        embeddings=embeddings,
        metadatas=[
            {
                "workspace_id": workspace_id,
                "material_id": material_id,
                "page_number": chunk["page_number"],
                "chunk_id": chunk["chunk_id"]
            }
            for chunk in chunks
        ]
    )


def search_chunks(
    workspace_id: int,
    query_embedding: list[float],
    top_k: int = 3,
    material_ids: list[int] | None = None
):
    """
    Find relevant chunks from a workspace.
    Optionally restrict search to selected materials.
    """

    if top_k <= 0:
        raise ValueError("top_k must be greater than zero.")

    collection = get_collection(workspace_id)

    if material_ids is not None and not material_ids:
        return []

    where = None

    if material_ids is not None:
        where = {
            "material_id": {
                "$in": material_ids
            }
        }

    # Count matching chunks using get().
    matching_results = collection.get(
        where=where,
        include=["metadatas"]
    )

    matching_count = len(matching_results["ids"])

    if matching_count == 0:
        return []

    # Retrieve only the matching chunks.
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
