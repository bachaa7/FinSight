import assert from "node:assert/strict";
import test from "node:test";
import { askDocumentQuestion } from "../../frontend/js/api.js";
import { initializeDocumentChat } from "../../frontend/js/document-chat.js";

const documentId = "c2399f72-311d-4b7a-bd41-c9223f2ef410";
const text = "📈 Рост выручки.\nПрибыль упала.";
const quote = "Прибыль упала.";
const start = Array.from(text.split("\n")[0]).length + 1;
const source = { number: 1, quote, start, end: start + Array.from(quote).length };

function control() {
  return {
    events: {}, attributes: {}, children: [], value: "", textContent: "", hidden: false, disabled: false,
    scrollTop: 0, scrollHeight: 300,
    addEventListener(name, callback) { this.events[name] = callback; },
    setAttribute(name, value) { this.attributes[name] = value; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    focus() { this.focused = true; },
    scrollIntoView() { this.scrolled = true; },
  };
}

function setup(t) {
  const ids = [
    "analysis-tab", "chat-tab", "analysis-panel", "chat-panel", "document-chat-form",
    "document-chat-question", "document-chat-submit", "document-chat-status",
    "document-chat-log", "document-text",
  ];
  const elements = Object.fromEntries(ids.map(id => [id, control()]));
  elements["chat-panel"].hidden = true;
  const originalDocument = globalThis.document;
  globalThis.document = {
    getElementById: id => elements[id],
    createElement: tag => Object.assign(control(), { tag }),
  };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  initializeDocumentChat(documentId, text);
  return elements;
}

function submit(elements) {
  return elements["document-chat-form"].events.submit({ preventDefault() {} });
}

test("tabs use one panel and support keyboard navigation", t => {
  const elements = setup(t);
  elements["analysis-tab"].events.keydown({ key: "ArrowRight", preventDefault() {} });
  assert.equal(elements["analysis-panel"].hidden, true);
  assert.equal(elements["chat-panel"].hidden, false);
  assert.equal(elements["chat-tab"].attributes["aria-selected"], "true");
  assert.equal(elements["chat-tab"].focused, true);
  elements["analysis-tab"].events.click();
  assert.equal(elements["analysis-panel"].hidden, false);
  assert.equal(elements["chat-panel"].hidden, true);
});

test("chat sends one question at a time and jumps to an exact Unicode citation", async t => {
  const elements = setup(t);
  elements["chat-tab"].events.click();
  const field = elements["document-chat-question"];
  field.value = "  Что с прибылью?  ";
  let respond;
  const fetch = t.mock.method(globalThis, "fetch", () => new Promise(resolve => { respond = resolve; }));
  const pending = submit(elements);
  assert.equal(elements["document-chat-submit"].disabled, true);
  assert.equal(field.value, "");
  const log = elements["document-chat-log"];
  const [prompt, reply] = log.children;
  assert.match(prompt.className, /chat-bubble-question/);
  assert.equal(prompt.textContent, "Что с прибылью?");
  assert.match(reply.className, /chat-bubble-answer/);
  assert.match(reply.children[0].textContent, /Looking for an answer/);
  assert.equal(log.scrollTop, log.scrollHeight);
  await submit(elements);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, `/documents/${documentId}/chat`);
  assert.equal(options.method, "POST");
  assert.deepEqual(JSON.parse(options.body), { question: "Что с прибылью?" });

  const answer = "<b>Прибыль упала.</b>";
  respond(Response.json({ answer, sources: [source] }));
  await pending;
  assert.equal(field.value, "");
  assert.equal(elements["document-chat-submit"].disabled, false);
  assert.deepEqual(log.children, [prompt, reply]);
  assert.equal(reply.children[0].textContent, answer);
  reply.children[1].children[0].children[1].events.click();
  const [before, mark, after] = elements["document-text"].children;
  assert.equal(mark.tag, "mark");
  assert.equal(mark.textContent, quote);
  assert.equal(before + mark.textContent + after, text);
  assert.equal(mark.scrolled, true);
});

test("a failed request keeps the question and lets the user retry", async t => {
  const elements = setup(t);
  const field = elements["document-chat-question"];
  field.value = "Why?";
  t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 503 }));
  await submit(elements);
  const [prompt, reply] = elements["document-chat-log"].children;
  assert.equal(prompt.textContent, "Why?");
  assert.match(reply.children[0].textContent, /Check that Ollama is running/);
  assert.equal(field.value, "Why?");
  assert.equal(field.disabled, false);
  assert.equal(elements["document-chat-submit"].disabled, false);
});

test("the API accepts an answer without sources and rejects malformed citations", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    answer: "The document does not say.", sources: [],
  }));
  assert.deepEqual((await askDocumentQuestion(documentId, "Why?")).sources, []);
  fetch.mock.mockImplementation(async () => Response.json({
    answer: "See source.", sources: [{ ...source, start: -1 }],
  }));
  await assert.rejects(askDocumentQuestion(documentId, "Why?"), /unexpected chat answer/);
});
