import test from "node:test";
import assert from "node:assert/strict";
import { deleteDocument } from "../../frontend/js/api.js";

const id = "c2399f72-311d-4b7a-bd41-c9223f2ef410";

test("deletion uses the document ID and accepts an empty 204 response", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.equal(await deleteDocument(id), "deleted");
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, `/documents/${id}`);
  assert.equal(options.method, "DELETE");
});

test("a stored-file error still removes the already deleted record from the catalogue", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    detail: "Запись удалена, но не удалось удалить файл",
  }, { status: 500 }));
  assert.equal(await deleteDocument(id), "file-left");
});

test("a database error does not report the record as deleted", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    detail: "Не удалось удалить документ",
  }, { status: 500 }));
  await assert.rejects(deleteDocument(id), /could not delete the document/);
});
