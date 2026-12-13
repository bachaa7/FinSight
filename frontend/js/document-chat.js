import { askDocumentQuestion } from "./api.js?v=5";

function showCitation(textElement, text, source) {
  // Python offsets count code points. JavaScript slices use UTF-16 code units.
  let start = 0;
  let characterIndex = 0;
  for (const character of text) {
    if (characterIndex === source.start) break;
    start += character.length;
    characterIndex += 1;
  }
  const end = start + source.quote.length;
  if (characterIndex !== source.start || text.slice(start, end) !== source.quote
      || Array.from(source.quote).length !== source.end - source.start) {
    return false;
  }

  const highlight = document.createElement("mark");
  highlight.className = "document-citation-highlight";
  highlight.tabIndex = -1;
  highlight.textContent = source.quote;
  textElement.replaceChildren(text.slice(0, start), highlight, text.slice(end));
  highlight.focus({ preventScroll: true });
  highlight.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

function showPending(bubble) {
  const pending = document.createElement("p");
  pending.className = "chat-pending";
  pending.textContent = "Looking for an answer in the document…";
  const dots = document.createElement("span");
  dots.className = "chat-pending-dots";
  dots.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 3; index += 1) {
    dots.append(document.createElement("span"));
  }
  pending.append(dots);
  bubble.replaceChildren(pending);
}

function renderAnswer(bubble, result, onCitation) {
  const answer = document.createElement("p");
  answer.className = "chat-answer";
  answer.textContent = result.answer;
  bubble.replaceChildren(answer);

  if (result.sources.length) {
    const sources = document.createElement("ul");
    sources.className = "chat-sources";
    sources.setAttribute("aria-label", "Sources");
    for (const source of result.sources) {
      const item = document.createElement("li");
      const quote = document.createElement("blockquote");
      quote.textContent = source.quote;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button";
      button.textContent = `Go to source ${source.number}`;
      button.addEventListener("click", () => onCitation(source));
      item.append(quote, button);
      sources.append(item);
    }
    bubble.append(sources);
  }
}

export function initializeDocumentChat(documentId, text) {
  const byId = id => document.getElementById(id);
  const tabs = [byId("analysis-tab"), byId("chat-tab")];
  const panels = [byId("analysis-panel"), byId("chat-panel")];
  const form = byId("document-chat-form");
  const input = byId("document-chat-question");
  const submit = byId("document-chat-submit");
  const status = byId("document-chat-status");
  const log = byId("document-chat-log");
  const textElement = byId("document-text");

  function scrollToLatest() {
    if (!panels[1].hidden) log.scrollTop = log.scrollHeight;
  }

  function selectTab(selected) {
    tabs.forEach((tab, index) => {
      const active = selected === index;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[index].hidden = !active;
    });
    scrollToLatest();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(index));
    tab.addEventListener("keydown", event => {
      let next;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = (index + 1) % tabs.length;
      else return;
      event.preventDefault();
      selectTab(next);
      tabs[next].focus();
    });
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const question = input.value.trim();
    if (!question) {
      status.textContent = "Enter a question about this document.";
      input.focus();
      return;
    }

    input.disabled = submit.disabled = true;
    input.value = "";
    status.textContent = "";
    const prompt = document.createElement("p");
    prompt.className = "chat-bubble chat-bubble-question";
    prompt.textContent = question;
    const reply = document.createElement("article");
    reply.className = "chat-bubble chat-bubble-answer";
    reply.setAttribute("aria-label", "FinSight answer");
    showPending(reply);
    log.append(prompt, reply);
    scrollToLatest();

    try {
      const result = await askDocumentQuestion(documentId, question);
      renderAnswer(reply, result, source => {
        status.textContent = showCitation(textElement, text, source)
          ? ""
          : "Could not locate this source in the document text.";
      });
    } catch (error) {
      const notice = document.createElement("p");
      notice.className = "chat-error";
      notice.textContent = error.message;
      reply.replaceChildren(notice);
      input.value = question;
    } finally {
      input.disabled = submit.disabled = false;
      scrollToLatest();
    }
  });
}
