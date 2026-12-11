import json
from urllib.request import Request, urlopen


def embed_text(text: str, *, is_query: bool = False) -> list[float]:

    if is_query:
        prefix = "search_query: "
    else:
        prefix = "search_document: "

    payload = {
        "model": "nomic-embed-text-v2-moe",
        "input": prefix + text,
        "truncate": False,
    }

    body = json.dumps(payload).encode("utf-8")
    request = Request(
        "http://127.0.0.1:11434/api/embed",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    with urlopen(request, timeout=180) as response:
        result = json.load(response)

    return result["embeddings"][0]
