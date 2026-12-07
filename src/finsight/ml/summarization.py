import json
from urllib.request import Request, urlopen


def summarize_document(text: str) -> str:
    payload = {
        "model": "qwen3.5:4b",
        "stream": False,
        "think": False,
        "prompt": (
            "Summarize the document below in three short bullet points. "
            "Write in the same language as the document. "
            "Use only facts from the document.\n\n"
            f"{text}"
        ),
    }

    body = json.dumps(payload).encode("utf-8")
    request = Request(
        "http://127.0.0.1:11434/api/generate",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    with urlopen(request, timeout=180) as response:
        result = json.load(response)

    return result["response"].strip()
