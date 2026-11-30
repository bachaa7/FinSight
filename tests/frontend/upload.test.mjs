import test from "node:test";
import assert from "node:assert/strict";
import { uploadDocument, UploadError } from "../../frontend/js/api.js";
import { validateUploadFile, MAX_FILE_SIZE_BYTES } from "../../frontend/js/upload.js";

test("file validation accepts supported names and the exact size limit", () => {
  for (const name of ["report.txt", "report.PDF", "financial report.docx", "отчёт.txt"]) {
    assert.equal(validateUploadFile({ name, size: MAX_FILE_SIZE_BYTES }), null);
  }
});

test("file validation rejects missing, empty, oversized and legacy DOC files", () => {
  assert.match(validateUploadFile(null), /Choose a file/);
  assert.match(validateUploadFile({ name: "report.doc", size: 100 }), /Only TXT, PDF and DOCX/);
  assert.match(validateUploadFile({ name: "report.pdf", size: MAX_FILE_SIZE_BYTES + 1 }), /20 MiB/);
  assert.match(validateUploadFile({ name: "empty.txt", size: 0 }), /empty/);
});

const savedDocument = {
  id: "c2399f72-311d-4b7a-bd41-c9223f2ef410",
  filename: "report.txt",
  created_at: "2026-11-30T12:00:00Z",
  word_count: 4,
  classification: { label: "Financial", confidence: 0.9 },
  sentiment: null,
};

test("upload sends one multipart field and lets the browser set the boundary", async t => {
  const file = new File(["Revenue increased this quarter."], "report.txt", { type: "text/plain" });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return Response.json(savedDocument);
  });
  const result = await uploadDocument(file);
  assert.deepEqual(result, savedDocument);
  assert.equal(requests.length, 1);
  const { url, options } = requests[0];
  assert.equal(url, "/documents");
  assert.equal(options.method, "POST");
  assert(options.body instanceof FormData);
  assert.deepEqual([...options.body.keys()], ["file"]);
  assert.equal(await options.body.get("file").text(), await file.text());
  assert.equal(new Headers(options.headers).get("content-type"), null);
});

for (const [status, detail, expected] of [
  [413, "Размер файла превышает 20 МБ", /20 MiB/],
  [415, "Поддерживаются только TXT, PDF и DOCX-файлы", /Only TXT, PDF and DOCX/],
  [422, "PDF защищён паролем", /Password-protected/],
  [422, "PDF не содержит извлекаемого текста", /Scanned PDFs/],
  [422, "TXT-файл должен быть в кодировке UTF-8", /UTF-8/],
  [422, "[E088] Text of length 1000001 exceeds maximum", /entity analysis/],
  [422, [{ loc: ["body", "file"], msg: "Field required" }], /could not be processed/],
]) {
  test(`HTTP ${status}: ${String(expected)} produces an English rejection`, async t => {
    const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ detail }, { status }));
    await assert.rejects(uploadDocument(new File(["content"], "report.txt")), error => {
      assert(error instanceof UploadError);
      assert.match(error.message, expected);
      assert.equal(error.outcomeUnknown, false);
      return true;
    });
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test("a connection failure is uncertain and never triggers an automatic POST retry", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Network error"); });
  await assert.rejects(uploadDocument(new File(["content"], "report.txt")), error => {
    assert(error instanceof UploadError);
    assert.equal(error.outcomeUnknown, true);
    assert.match(error.message, /may have completed/);
    return true;
  });
  assert.equal(fetch.mock.callCount(), 1);
});

test("HTTP 500 may follow a committed upload and requires checking the list", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("Internal Server Error", { status: 500 }));
  await assert.rejects(uploadDocument(new File(["content"], "report.txt")), error => {
    assert.equal(error.outcomeUnknown, true);
    assert.match(error.message, /Refresh the list/);
    return true;
  });
  assert.equal(fetch.mock.callCount(), 1);
});

for (const [name, response] of [
  ["invalid JSON", () => new Response("not JSON", { status: 200 })],
  ["missing fields", () => Response.json({ id: savedDocument.id })],
]) {
  test(`a successful response with ${name} must not encourage duplicate uploads`, async t => {
    t.mock.method(globalThis, "fetch", response);
    await assert.rejects(uploadDocument(new File(["content"], "report.txt")), error => {
      assert.equal(error.outcomeUnknown, true);
      assert.match(error.message, /already have been saved/);
      return true;
    });
  });
}
