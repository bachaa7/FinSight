from json import JSONDecodeError
from types import SimpleNamespace
from urllib.error import URLError
from uuid import uuid4

import pytest

from finsight.documents.rag_answer import format_chat_sources, resolve_chat_evidence
from finsight.models import DocumentChunk


def test_resolve_chat_evidence_finds_exact_text_in_search_order():
    text = "📊 Repair booking is available at the service center in Leeds. Boxes were tested."
    boundary = text.index("Boxes")
    chunks = [
        DocumentChunk(start=boundary, end=len(text)),
        DocumentChunk(start=0, end=boundary),
    ]
    quote = "service center in Leeds"
    start = text.index(quote)
    assert resolve_chat_evidence(text, chunks, [quote]) == [
        {"number": 2, "quote": quote, "start": start, "end": start + len(quote)}
    ]
    assert resolve_chat_evidence(text, chunks, []) == []
    assert format_chat_sources(text, chunks) == (
        f"[2] {text[:boundary]}\n\n[1] {text[boundary:]}"
    )


@pytest.mark.parametrize(
    "quote", ["service center in Leeds", "Boxes were shipped.", " "]
)
def test_resolve_chat_evidence_rejects_text_outside_retrieved_chunks(quote):
    text = (
        "Repair booking is available at the service center in Leeds. Boxes were tested."
    )
    chunks = [DocumentChunk(start=text.index("Boxes"), end=len(text))]

    with pytest.raises(ValueError):
        resolve_chat_evidence(text, chunks, [quote])


@pytest.mark.parametrize("with_evidence", [True, False])
def test_chat_returns_answer_and_exact_sources(
    api_client, api_module, api_session, stored_document, monkeypatch, with_evidence
):
    api_session.get.return_value = stored_document
    chunk = SimpleNamespace(start=4, end=12)
    quote = stored_document.text[5:10]

    def retrieve(session, document, question):
        assert session is api_session
        assert document is stored_document
        assert question == "What does this say?"
        return [chunk]

    def generate(question, sources):
        assert question == "What does this say?"
        assert sources == f"[1] {stored_document.text[4:12]}"
        return {
            "answer": "Document answer.",
            "evidence": [quote] if with_evidence else [],
        }

    monkeypatch.setattr(api_module, "retrieve_document_chunks", retrieve)
    monkeypatch.setattr(api_module, "generate_chat_answer", generate)
    response = api_client.post(
        f"/documents/{stored_document.id}/chat",
        json={"question": " What does this say? "},
    )
    expected_sources = (
        [{"number": 1, "quote": quote, "start": 5, "end": 10}] if with_evidence else []
    )
    assert response.status_code == 200
    assert response.json() == {
        "answer": "Document answer.",
        "sources": expected_sources,
    }


@pytest.mark.parametrize(
    ("failure", "status"),
    [
        ({"answer": "Bad citation.", "evidence": ["Invented quote."]}, 502),
        ({"answer": "Old response format.", "source_numbers": [1]}, 502),
        (JSONDecodeError("Invalid answer", "{", 1), 502),
        (URLError("Connection refused"), 503),
    ],
)
def test_chat_handles_invalid_or_unavailable_model(
    api_client, api_module, api_session, stored_document, monkeypatch, failure, status
):
    api_session.get.return_value = stored_document
    monkeypatch.setattr(
        api_module,
        "retrieve_document_chunks",
        lambda *_: [SimpleNamespace(start=0, end=8)],
    )

    def generate(*_):
        if isinstance(failure, Exception):
            raise failure
        return failure

    monkeypatch.setattr(api_module, "generate_chat_answer", generate)
    response = api_client.post(
        f"/documents/{stored_document.id}/chat", json={"question": "Why?"}
    )
    assert response.status_code == status


def test_chat_rejects_blank_question_or_missing_document(api_client, api_session):
    path = f"/documents/{uuid4()}/chat"
    assert api_client.post(path, json={"question": "  "}).status_code == 422
    api_session.get.assert_not_called()
    assert api_client.post(path, json={"question": "Why?"}).status_code == 404
