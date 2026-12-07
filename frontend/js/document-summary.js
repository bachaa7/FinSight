import { generateDocumentSummary } from "./api.js?v=4";

export function bindDocumentSummary(button, status, summary, documentId) {
  button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "Generating summary…";
    try {
      summary.textContent = await generateDocumentSummary(documentId);
      summary.hidden = false;
      status.textContent = "Summary ready.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}
