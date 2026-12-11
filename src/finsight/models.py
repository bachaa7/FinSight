from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from pgvector.sqlalchemy import VECTOR
from sqlalchemy import DateTime, ForeignKey, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[UUID] = mapped_column(
        primary_key=True,
        default=uuid4,
    )
    filename: Mapped[str] = mapped_column()
    content_type: Mapped[str | None] = mapped_column()
    storage_path: Mapped[str] = mapped_column()
    text: Mapped[str] = mapped_column(Text)
    word_count: Mapped[int] = mapped_column()
    classification: Mapped[dict[str, Any]] = mapped_column(JSONB)
    entities: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB)
    sentiment: Mapped[dict[str, Any] | None] = mapped_column(JSONB)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class DocumentChunk(Base):
    __tablename__ = "document_chunks"
    __table_args__ = (
        UniqueConstraint(
            "document_id",
            "index_version",
            "chunk_index",
            name="uq_document_chunks_document_version_index",
        ),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[UUID] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE")
    )
    chunk_index: Mapped[int] = mapped_column()
    start: Mapped[int] = mapped_column()
    end: Mapped[int] = mapped_column()
    embedding = mapped_column(VECTOR(768), nullable=False)
    index_version: Mapped[int] = mapped_column()
