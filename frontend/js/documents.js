import { getDocuments } from "./api.js?v=4";
import { bindDocumentSummary } from "./document-summary.js";
import { initializeTheme } from "./theme.js";
import { initializeUpload } from "./upload.js?v=3";
import { initializeDeleteDialog } from "./delete-document.js";
import { documentPageUrl, formatDate, formatNumber, formatProbability, sentimentName } from "./document-format.js";

const grid = document.querySelector("#documents-grid");
const template = document.querySelector("#document-card-template");
const count = document.querySelector("#document-count");
const refreshButton = document.querySelector("#refresh-button");
const loadingMessage = document.querySelector("#loading-message");
const emptyMessage = document.querySelector("#empty-message");
const errorMessage = document.querySelector("#error-message");
const listStatus = document.querySelector("#list-status");
const deleteNotice = document.querySelector("#delete-notice");

let latestListRequest = 0;

function createDocumentCard(record) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.documentId = record.id;

  // Use textContent for server-provided text: filenames must never become HTML.
  card.querySelector(".file-name").textContent = record.filename;
  const extension = record.filename.includes(".") ? record.filename.split(".").pop() : "File";
  card.querySelector(".file-format").textContent = extension.toUpperCase();
  card.querySelector(".word-count").textContent = `${formatNumber(record.word_count)} words`;
  card.querySelector(".document-category").textContent = record.classification.label;
  card.querySelector(".classification-confidence").textContent =
    `${formatProbability(record.classification.confidence)} model probability`;
  const openLink = card.querySelector(".document-card-link");
  openLink.href = documentPageUrl(record.id);
  openLink.setAttribute("aria-label", `Open document: ${record.filename}`);
  const deleteButton = card.querySelector(".delete-document");
  deleteButton.setAttribute("aria-label", `Delete ${record.filename}`);
  deleteButton.addEventListener("click", () => openDeleteDialog(record));
  const summaryButton = card.querySelector(".card-summary-button");
  summaryButton.setAttribute("aria-label", `Generate summary for ${record.filename}`);
  bindDocumentSummary(
    summaryButton,
    card.querySelector(".card-summary-status"),
    card.querySelector(".card-summary"),
    record.id,
  );

  const uploadedDate = formatDate(record.created_at);
  const dateElement = card.querySelector(".document-date");
  dateElement.textContent = uploadedDate ?? "Date unavailable";
  if (uploadedDate) dateElement.dateTime = record.created_at;

  const sentimentElement = card.querySelector(".document-sentiment");
  if (record.sentiment === null || record.sentiment === undefined) {
    sentimentElement.textContent = "Not analysed";
    sentimentElement.classList.add("sentiment-missing");
  } else {
    const label = record.sentiment.label;
    sentimentElement.textContent = sentimentName(label);
    if (label === "positive" || label === "negative") {
      sentimentElement.classList.add(`sentiment-${label}`);
    }
  }
  return card;
}

async function loadDocuments() {
  // A slow earlier refresh must not overwrite a list loaded after an upload.
  const requestId = ++latestListRequest;
  refreshButton.disabled = true;
  grid.setAttribute("aria-busy", "true");
  loadingMessage.hidden = false;
  emptyMessage.hidden = true;
  errorMessage.hidden = true;
  listStatus.textContent = "";

  try {
    const documents = await getDocuments();
    if (requestId !== latestListRequest) return;
    const cards = documents.map(createDocumentCard);
    grid.replaceChildren(...cards);
    count.textContent = formatNumber(documents.length);
    emptyMessage.hidden = documents.length > 0;
    listStatus.textContent = `${documents.length} ${documents.length === 1 ? "document" : "documents"}.`;
  } catch (error) {
    if (requestId !== latestListRequest) return;
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
    if (grid.childElementCount > 0) {
      listStatus.textContent = "Showing the previously loaded list. Use Refresh to try again.";
    }
  } finally {
    if (requestId === latestListRequest) {
      loadingMessage.hidden = true;
      grid.setAttribute("aria-busy", "false");
      refreshButton.disabled = false;
    }
  }
}

initializeTheme(document.querySelector("#theme-select"));
const openDeleteDialog = initializeDeleteDialog(async (record, result) => {
  const card = [...grid.children].find(item => item.dataset.documentId === record.id);
  card?.remove();
  count.textContent = formatNumber(grid.childElementCount);
  if (result === "file-left") {
    deleteNotice.textContent = `Removed ${record.filename} from the catalogue. The server could not remove the stored file.`;
  } else if (result === "missing") {
    deleteNotice.textContent = `${record.filename} was already removed.`;
  } else {
    deleteNotice.textContent = `Deleted ${record.filename}.`;
  }
  deleteNotice.classList.toggle("has-warning", result === "file-left");
  document.querySelector("#open-upload-button").focus();
  await loadDocuments();
});
initializeUpload({
  onUploaded: async record => {
    // Show the returned record immediately: a later GET failure must not make
    // a successful upload look like it failed and encourage duplicate uploads.
    if (![...grid.children].some(card => card.dataset.documentId === record.id)) {
      grid.prepend(createDocumentCard(record));
    }
    count.textContent = formatNumber(grid.childElementCount);
    emptyMessage.hidden = true;
    await loadDocuments();
    listStatus.textContent = `Uploaded: ${record.filename}.${errorMessage.hidden ? "" : " The list could not be refreshed; the uploaded document is shown above."}`;
  },
  onCheckList: loadDocuments,
});
refreshButton.addEventListener("click", loadDocuments);
loadDocuments();
