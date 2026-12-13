import { getDocument, getDocuments } from "./api.js?v=4";
import { bindDocumentSummary } from "./document-summary.js";
import { initializeDocumentChat } from "./document-chat.js?v=2";
import { initializeTheme } from "./theme.js";
import { documentPageUrl, formatDate, formatNumber } from "./document-format.js";
import { renderClassification, renderSentiment } from "./analysis-results.js";

const documentId = new URLSearchParams(window.location.search).get("id")?.toLowerCase();
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const activeId = uuidPattern.test(documentId ?? "") ? documentId : null;
const byId = id => document.getElementById(id);
const entityNames = new Map([
  ["ORG", "Organisations"],
  ["MONEY", "Amounts"],
  ["DATE", "Dates"],
  ["PERCENT", "Percentages"],
]);

async function loadSidebar() {
  const status = byId("workspace-files-status");
  try {
    const records = await getDocuments();
    const links = records.map(record => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = documentPageUrl(record.id);
      link.textContent = record.filename;
      if (record.id === activeId) link.setAttribute("aria-current", "page");
      item.append(link);
      return item;
    });
    byId("workspace-files").replaceChildren(...links);
    status.textContent = links.length ? "" : "No saved documents.";
  } catch {
    status.textContent = "Could not load the document list.";
  }
}

function renderEntities(entities) {
  if (!entities?.length) {
    const status = byId("entities-status");
    status.textContent = entities ? "No supported entities found." : "Entity analysis is unavailable for this document.";
    status.hidden = false;
    return;
  }

  const groups = new Map();
  for (const entity of entities) {
    if (!groups.has(entity.label)) groups.set(entity.label, new Set());
    groups.get(entity.label).add(entity.text);
  }

  const container = byId("document-entities");
  for (const [label, values] of groups) {
    const group = document.createElement("details");
    const heading = document.createElement("summary");
    heading.textContent = `${entityNames.get(label) ?? label} (${formatNumber(values.size)})`;
    const list = document.createElement("ul");
    for (const value of values) {
      const item = document.createElement("li");
      item.textContent = value;
      list.append(item);
    }
    group.append(heading, list);
    container.append(group);
  }
}

function renderDocument(record) {
  document.title = `${record.filename} — FinSight`;
  byId("document-name").textContent = record.filename;
  const uploaded = formatDate(record.created_at);
  if (uploaded) {
    byId("document-metadata").textContent = `Uploaded ${uploaded}`;
    byId("document-metadata").hidden = false;
  }
  byId("document-text").textContent = record.text;
  renderClassification(record.classification);
  renderSentiment(record.sentiment);
  byId("stat-words").textContent = formatNumber(record.statistics.word_count);
  byId("stat-characters").textContent = formatNumber(record.statistics.char_count);
  byId("stat-sentences").textContent = formatNumber(record.statistics.sentence_count);
  renderEntities(record.entities);
  initializeDocumentChat(record.id, record.text);
  byId("document-panes").hidden = false;
  document.querySelector(".workspace-header .workspace-jump").hidden = false;
}

async function loadDocument() {
  try {
    if (!activeId) throw new Error("Choose a document from the catalogue.");
    renderDocument(await getDocument(activeId));
  } catch (error) {
    const message = byId("document-error");
    message.textContent = error.message;
    message.hidden = false;
  } finally {
    byId("document-loading").hidden = true;
  }
}

bindDocumentSummary(byId("generate-summary"), byId("summary-status"), byId("document-summary"), activeId);

initializeTheme(byId("theme-select"));
loadSidebar();
loadDocument();
