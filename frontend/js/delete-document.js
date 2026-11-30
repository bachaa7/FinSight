import { deleteDocument } from "./api.js?v=4";

export function initializeDeleteDialog(onRemoved) {
  const dialog = document.querySelector("#delete-dialog");
  const form = document.querySelector("#delete-form");
  const filename = document.querySelector("#delete-filename");
  const errorMessage = document.querySelector("#delete-error");
  const progress = document.querySelector("#delete-progress");
  const cancel = document.querySelector("#cancel-delete-button");
  const confirm = document.querySelector("#confirm-delete-button");
  let pending = null;
  let deleting = false;

  function setDeleting(value) {
    deleting = value;
    cancel.disabled = value;
    confirm.disabled = value;
    progress.hidden = !value;
  }

  cancel.addEventListener("click", () => {
    if (!deleting) dialog.close();
  });
  dialog.addEventListener("cancel", event => {
    if (deleting) event.preventDefault();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!pending || deleting) return;
    const record = pending;
    errorMessage.hidden = true;
    setDeleting(true);
    let result;
    try {
      result = await deleteDocument(record.id);
    } catch (error) {
      errorMessage.textContent = error.message;
      errorMessage.hidden = false;
    } finally {
      setDeleting(false);
    }
    if (result) {
      dialog.close();
      onRemoved(record, result);
    } else {
      confirm.focus();
    }
  });

  return record => {
    if (dialog.open) return;
    pending = record;
    filename.textContent = record.filename;
    errorMessage.hidden = true;
    dialog.showModal();
  };
}
