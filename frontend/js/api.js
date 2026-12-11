// All URLs are relative: the page and the API are served by the same FastAPI app.
async function requestJson(path, errorMessage, { json, method = "GET", timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const options = {
    method,
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: controller.signal,
  };
  if (json !== undefined) {
    options.method = "POST";
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(json);
  }

  try {
    const response = await fetch(path, options);

    if (!response.ok) {
      throw new Error(errorMessage(response.status));
    }

    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("The server took too long to respond. Try again.");
    }
    if (error instanceof TypeError) {
      throw new Error("Cannot reach the server. Check that FinSight is running.");
    }
    if (error instanceof SyntaxError) {
      throw new Error("The server returned an unreadable response. Try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getDocuments() {
  const documents = await requestJson("/documents", status => (
    `The document list could not be loaded (HTTP ${status}).`
  ));
  if (!Array.isArray(documents)) {
    throw new Error("The server returned an unexpected document list.");
  }
  return documents;
}

export async function getDocument(id) {
  const document = await requestJson(`/documents/${encodeURIComponent(id)}`, status => {
    if (status === 404) return "Document not found. It may have been deleted.";
    return `The document could not be loaded (HTTP ${status}).`;
  });
  if (typeof document?.text !== "string" || !document.statistics || !document.classification) {
    throw new Error("The server returned an unexpected document.");
  }
  return document;
}

export async function generateDocumentSummary(id) {
  const result = await requestJson(`/documents/${encodeURIComponent(id)}/summary`, status => {
    if (status === 404) return "Document not found. It may have been deleted.";
    if (status === 503) return "Summary generation is unavailable. Check that Ollama is running and try again.";
    return `Could not generate the summary (HTTP ${status}). Try again.`;
  }, { method: "POST", timeoutMs: 190000 });
  if (typeof result?.summary !== "string" || !result.summary.trim()) {
    throw new Error("The model returned an empty summary. Try again.");
  }
  return result.summary;
}

export async function askDocumentQuestion(id, question) {
  const result = await requestJson(`/documents/${encodeURIComponent(id)}/chat`, status => {
    if (status === 404) return "Document not found. It may have been deleted.";
    if (status === 422) return "Enter a valid question and try again.";
    if (status === 502) return "Could not get an answer from Ollama. Try again.";
    if (status === 503) return "Chat is unavailable. Check that Ollama is running and try again.";
    return `Could not answer the question (HTTP ${status}). Try again.`;
  }, { json: { question }, timeoutMs: 300000 });
  if (typeof result?.answer !== "string" || !result.answer.trim()
      || !Array.isArray(result.sources) || !result.sources.every(source => (
        source && Number.isInteger(source.number) && source.number > 0
        && typeof source.quote === "string" && Number.isInteger(source.start)
        && Number.isInteger(source.end) && source.start >= 0 && source.end > source.start
      ))) {
    throw new Error("The server returned an unexpected chat answer. Try again.");
  }
  return result;
}

function analyseText(path, text, subject) {
  return requestJson(path, status => {
    if (status === 422) return "This text could not be analysed. Try a shorter excerpt.";
    return `${subject} is unavailable (HTTP ${status}).`;
  }, { json: { text }, timeoutMs: 120000 });
}

export function classifyText(text) {
  return analyseText("/classify", text, "Classification");
}

export function analyseTextSentiment(text) {
  return analyseText("/sentiment", text, "Sentiment analysis");
}

export async function deleteDocument(id) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(`/documents/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (response.status === 204) return "deleted";
    if (response.status === 404) return "missing";

    // The API commits the deletion before removing the stored file.
    const error = await response.json().catch(() => null);
    if (response.status === 500 && error?.detail === "Запись удалена, но не удалось удалить файл") {
      return "file-left";
    }
    if (response.status === 500 && error?.detail === "Не удалось удалить документ") {
      throw new Error("The server could not delete the document. Try again.");
    }
    throw new Error(`The server could not confirm deletion (HTTP ${response.status}). Refresh the list to check.`);
  } catch (error) {
    if (error.name === "AbortError" || error instanceof TypeError) {
      throw new Error("Deletion could not be confirmed. Close this window and refresh the list to check.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export class UploadError extends Error {
  constructor(message, outcomeUnknown = false) {
    super(message);
    this.name = "UploadError";
    this.outcomeUnknown = outcomeUnknown;
  }
}

const uploadErrorMessages = new Map([
  ["TXT-файл должен быть в кодировке UTF-8", "The TXT file must use UTF-8 encoding."],
  ["Текст не должен быть пустым", "The document does not contain readable text."],
  ["PDF защищён паролем", "Password-protected PDF files are not supported."],
  ["PDF не содержит извлекаемого текста", "The PDF has no extractable text. Scanned PDFs require OCR and are not supported yet."],
  ["Не удалось прочитать PDF-файл", "The PDF could not be read. Check that the file is a valid PDF."],
  ["DOCX не содержит извлекаемого текста", "The DOCX file does not contain readable text."],
  ["Не удалось прочитать DOCX-файл", "The DOCX file could not be read. Check that the file is a valid DOCX."],
]);

export async function uploadDocument(file) {
  const form = new FormData();
  form.append("file", file);

  // Do not set Content-Type: the browser adds the multipart boundary itself.
  // No automatic timeout or retry: the server may already have saved the file.
  let response;
  try {
    response = await fetch("/documents", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: form,
    });
  } catch {
    throw new UploadError("The connection was interrupted. The upload may have completed. Refresh the list before trying again.", true);
  }

  if (!response.ok) {
    if (response.status >= 500) {
      throw new UploadError("The server could not confirm the upload. Refresh the list before trying again; the document may already have been saved.", true);
    }
    if (response.status === 413) {
      throw new UploadError("The file exceeds the 20 MiB limit.");
    }
    if (response.status === 415) {
      throw new UploadError("Only TXT, PDF and DOCX files are supported.");
    }
    let detail;
    try {
      detail = (await response.json()).detail;
    } catch {
      // A proxy may return a non-JSON error; retain an English fallback.
    }
    if (response.status === 422) {
      const message = uploadErrorMessages.get(detail);
      if (message) throw new UploadError(message);
      if (typeof detail === "string" && detail.includes("[E088]")) {
        throw new UploadError("The text is too long for entity analysis. Try a shorter document.");
      }
      throw new UploadError("The document could not be processed. Check that it contains readable text in a supported format.");
    }
    throw new UploadError(`The upload was rejected (HTTP ${response.status}).`);
  }

  try {
    const document = await response.json();
    if (!document || typeof document.id !== "string" || typeof document.filename !== "string"
        || !Number.isInteger(document.word_count) || typeof document.created_at !== "string"
        || typeof document.classification?.label !== "string"
        || typeof document.classification?.confidence !== "number") {
      throw new Error("Incomplete document response");
    }
    return document;
  } catch {
    throw new UploadError("The server response could not be read. The document may already have been saved. Refresh the list before trying again.", true);
  }
}
