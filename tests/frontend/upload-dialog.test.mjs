import test from "node:test";
import assert from "node:assert/strict";
import { initializeUpload } from "../../frontend/js/upload.js";

// Small control stand-ins test the upload workflow, not browser layout.
function control() {
  return {
    events: {}, files: [], value: "", textContent: "", hidden: false, disabled: false,
    open: false, attributes: {}, classList: { add() {}, remove() {}, toggle() {} },
    addEventListener(name, handler) { this.events[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; },
    showModal() { this.open = true; }, close() { this.open = false; },
    focus() {}, reset() {},
  };
}

function setup(t) {
  const names = ["upload-dialog", "upload-form", "upload-file", "upload-drop-zone",
    "upload-description", "upload-selection", "selected-file", "selected-file-status",
    "upload-error", "upload-progress", "submit-upload-button",
    "cancel-upload-button", "close-upload-button", "check-upload-button",
    "open-upload-button", "empty-upload-button"];
  const elements = Object.fromEntries(names.map(name => [name, control()]));
  const originalDocument = globalThis.document;
  globalThis.document = { querySelector: selector => elements[selector.slice(1)] };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  const callbacks = { onUploaded: t.mock.fn(), onCheckList: t.mock.fn() };
  initializeUpload(callbacks);
  elements["open-upload-button"].events.click();
  const chooseFile = file => {
    elements["upload-file"].files = [file];
    elements["upload-file"].events.change();
  };
  return { elements, callbacks, chooseFile };
}

const event = () => ({ prevented: false, preventDefault() { this.prevented = true; } });
const saved = { id: "test-id", filename: "report.txt", word_count: 4,
  created_at: "2026-11-30T12:00:00Z", classification: { label: "Financial", confidence: 0.9 } };

test("an in-flight upload blocks duplicate submissions, file changes and Escape", async t => {
  const { elements: e, callbacks, chooseFile } = setup(t);
  let respond;
  const fetch = t.mock.method(globalThis, "fetch", () => new Promise(resolve => { respond = resolve; }));
  chooseFile(new File(["Revenue increased this quarter."], "report.txt"));
  assert.equal(e["selected-file"].textContent, "report.txt");
  assert.equal(e["selected-file-status"].textContent, "Ready to upload");
  const pending = e["upload-form"].events.submit(event());
  assert.equal(e["submit-upload-button"].disabled, true);
  assert.equal(e["upload-file"].disabled, true);
  assert.equal(e["cancel-upload-button"].disabled, true);
  assert.equal(e["upload-progress"].hidden, false);
  assert.equal(e["selected-file-status"].textContent, "Uploading and analysing…");
  await e["upload-form"].events.submit(event());
  assert.equal(fetch.mock.callCount(), 1);
  const escape = event(); e["upload-dialog"].events.cancel(escape);
  assert.equal(escape.prevented, true);
  respond(Response.json(saved));
  await pending;
  assert.equal(e["upload-dialog"].open, true);
  assert.equal(e["selected-file-status"].textContent, "Document uploaded");
  assert.equal(e["selected-file"].textContent, "report.txt");
  assert.equal(e["submit-upload-button"].hidden, true);
  assert.equal(e["cancel-upload-button"].textContent, "Done");
  await e["upload-form"].events.submit(event());
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(callbacks.onUploaded.mock.callCount(), 1);
  assert.deepEqual(callbacks.onUploaded.mock.calls[0].arguments[0], saved);
  e["cancel-upload-button"].events.click();
  assert.equal(e["upload-dialog"].open, false);
  e["open-upload-button"].events.click();
  assert.equal(e["selected-file-status"].textContent, "No file selected.");
});

test("a known processing rejection keeps the dialog open and allows correction", async t => {
  const { elements: e, callbacks, chooseFile } = setup(t);
  t.mock.method(globalThis, "fetch", async () => Response.json({ detail: "PDF защищён паролем" }, { status: 422 }));
  chooseFile(new File(["not a real PDF"], "report.pdf"));
  await e["upload-form"].events.submit(event());
  assert.equal(e["upload-dialog"].open, true);
  assert.match(e["upload-error"].textContent, /Password-protected/);
  assert.equal(e["upload-file"].disabled, false);
  assert.equal(e["submit-upload-button"].disabled, false);
  assert.equal(callbacks.onUploaded.mock.callCount(), 0);
});

test("an uncertain upload offers list refresh instead of another POST", async t => {
  const { elements: e, callbacks, chooseFile } = setup(t);
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Connection lost"); });
  chooseFile(new File(["content"], "report.txt"));
  await e["upload-form"].events.submit(event());
  assert.equal(e["check-upload-button"].hidden, false);
  assert.equal(e["submit-upload-button"].hidden, true);
  assert.equal(e["upload-file"].disabled, true);
  await e["upload-form"].events.submit(event());
  assert.equal(fetch.mock.callCount(), 1);
  e["check-upload-button"].events.click();
  assert.equal(e["upload-dialog"].open, false);
  assert.equal(callbacks.onCheckList.mock.callCount(), 1);
});

test("dropping several files clears the previous selection and blocks submit", t => {
  const { elements: e, chooseFile } = setup(t);
  chooseFile(new File(["content"], "first.txt"));
  assert.equal(e["submit-upload-button"].disabled, false);
  e["upload-drop-zone"].events.drop({ ...event(), dataTransfer: {
    files: [new File(["a"], "a.txt"), new File(["b"], "b.txt")],
  } });
  assert.match(e["upload-error"].textContent, /one document at a time/);
  assert.equal(e["submit-upload-button"].disabled, true);
});
