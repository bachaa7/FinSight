from .statistics import sentence_splitter


def get_sentence_spans(text: str) -> list[tuple[int, int]]:
    doc = sentence_splitter(text)

    spans = []
    for sentence in doc.sents:
        if sentence.text.strip():
            spans.append((sentence.start_char, sentence.end_char))
    return spans


def get_chunk_spans(text: str, max_chars: int = 600) -> list[tuple[int, int]]:
    sentence_spans = get_sentence_spans(text)
    if not sentence_spans:
        return []
    chunk_spans = []
    chunk_start, chunk_end = sentence_spans[0]

    for sentence_start, sentence_end in sentence_spans[1:]:
        if sentence_end - chunk_start <= max_chars:
            chunk_end = sentence_end
        else:
            chunk_spans.append((chunk_start, chunk_end))
            chunk_start, chunk_end = sentence_start, sentence_end

    chunk_spans.append((chunk_start, chunk_end))

    result = []
    for start, end in chunk_spans:
        result.extend(split_long_span(text, start, end, max_chars))
    return result


def split_long_span(
    text: str, start: int, end: int, max_chars: int
) -> list[tuple[int, int]]:
    if max_chars <= 0:
        raise ValueError

    spans = []

    while end - start > max_chars:
        limit = start + max_chars
        space = text.rfind(" ", start + 1, limit + 1)
        cut = space if space != -1 else limit
        spans.append((start, cut))
        start = cut
    spans.append((start, end))
    return spans
