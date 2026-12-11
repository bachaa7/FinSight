from uuid import UUID

from psycopg.errors import UniqueViolation
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..ml.embeddings import embed_text
from ..models import Document, DocumentChunk
from .rag_chunking import get_chunk_spans

INDEX_VERSION = 1


def build_document_chunks(document: Document) -> list[DocumentChunk]:
    chunks = []
    text = document.text
    for start, end in get_chunk_spans(text):
        chunk_text = text[start:end]
        if not chunk_text.strip():
            continue
        embedding = embed_text(chunk_text)
        chunk = DocumentChunk(
            document_id=document.id,
            chunk_index=len(chunks),
            start=start,
            end=end,
            embedding=embedding,
            index_version=INDEX_VERSION,
        )
        chunks.append(chunk)
    return chunks


def has_document_index(session: Session, document_id: UUID) -> bool:
    statement = (
        select(DocumentChunk.id)
        .where(
            DocumentChunk.document_id == document_id,
            DocumentChunk.index_version == INDEX_VERSION,
        )
        .limit(1)
    )

    return session.scalar(statement) is not None


def ensure_document_index(session: Session, document: Document) -> None:

    if has_document_index(session, document.id):
        return

    chunks = build_document_chunks(document)

    if not chunks:
        return

    session.add_all(chunks)

    try:
        session.commit()
    except IntegrityError as error:
        session.rollback()
        if (
            isinstance(error.orig, UniqueViolation)
            and error.orig.diag.constraint_name
            == "uq_document_chunks_document_version_index"
        ):
            return
        raise


def find_relevant_chunks(
    session: Session,
    document_id: UUID,
    question_embedding: list[float],
) -> list[DocumentChunk]:
    statement = (
        select(DocumentChunk)
        .where(
            DocumentChunk.document_id == document_id,
            DocumentChunk.index_version == INDEX_VERSION,
        )
        .order_by(
            DocumentChunk.embedding.cosine_distance(question_embedding),
            DocumentChunk.chunk_index,
        )
        .limit(5)
    )
    return list(session.scalars(statement))


def retrieve_document_chunks(
    session: Session,
    document: Document,
    question: str,
) -> list[DocumentChunk]:
    ensure_document_index(session, document)
    question_embedding = embed_text(question, is_query=True)
    return find_relevant_chunks(session, document.id, question_embedding)
