import { uploadDocument } from "./api.js?v=2";

export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

export function validateUploadFile(file) {
  if (!file) return "Choose a file first.";
  if (!/\.(txt|pdf|docx)$/i.test(file.name)) return "Only TXT, PDF and DOCX files are supported.";
  if (file.size > MAX_FILE_SIZE_BYTES) return "The file exceeds the 20 MiB limit.";
  if (file.size === 0) return "The file is empty. Choose a document containing text.";
  return null;
}

export function initializeUpload({ onUploaded, onCheckList }) {
  const dialog = document.querySelector("#upload-dialog");
  const form = document.querySelector("#upload-form");
  const input = document.querySelector("#upload-file");
  const description = document.querySelector("#upload-description");
  const dropZone = document.querySelector("#upload-drop-zone");
  const selection = document.querySelector("#upload-selection");
  const selectedFile = document.querySelector("#selected-file");
  const selectedFileStatus = document.querySelector("#selected-file-status");
  const errorMessage = document.querySelector("#upload-error");
  const progress = document.querySelector("#upload-progress");
  const submit = document.querySelector("#submit-upload-button");
  const cancel = document.querySelector("#cancel-upload-button");
  const close = document.querySelector("#close-upload-button");
  const checkList = document.querySelector("#check-upload-button");
  const openButtons = [document.querySelector("#open-upload-button"), document.querySelector("#empty-upload-button")];
  let file = null;
  let uploading = false;
  let outcomeUnknown = false;
  let completed = false;

  function showSelection(filename, status) {
    selectedFile.textContent = filename;
    selectedFile.hidden = !filename;
    selectedFileStatus.textContent = status;
    selection.classList.toggle("has-file", Boolean(filename));
    selection.classList.toggle("is-complete", completed);
  }

  function showError(message) {
    errorMessage.textContent = message ?? "";
    errorMessage.hidden = !message;
  }

  function setBusy(busy) {
    uploading = busy;
    input.disabled = busy || outcomeUnknown || completed;
    submit.disabled = input.disabled || Boolean(validateUploadFile(file));
    submit.hidden = outcomeUnknown || completed;
    cancel.disabled = busy;
    close.disabled = busy;
    progress.hidden = !busy;
    submit.textContent = busy ? "Analysing…" : "Upload and analyse";
  }

  function reset() {
    form.reset();
    file = null;
    outcomeUnknown = false;
    completed = false;
    description.hidden = false;
    dropZone.hidden = false;
    showSelection("", "No file selected.");
    checkList.hidden = true;
    cancel.textContent = "Cancel";
    cancel.classList.remove("button-primary");
    dropZone.classList.remove("is-dragging");
    showError(null);
    setBusy(false);
  }

  function chooseFile(nextFile) {
    if (uploading || outcomeUnknown || completed) return;
    file = nextFile ?? null;
    const error = file ? validateUploadFile(file) : null;
    showSelection(file?.name ?? "", file ? (error ? "Check selected file" : "Ready to upload") : "No file selected.");
    showError(error);
    setBusy(false);
  }

  openButtons.forEach(button => button.addEventListener("click", () => {
    if (dialog.open) return;
    reset();
    dialog.showModal();
  }));
  [cancel, close].forEach(button => button.addEventListener("click", () => {
    if (!uploading) dialog.close();
  }));
  dialog.addEventListener("cancel", event => {
    // Escape must not hide an in-flight POST and make a second upload look safe.
    if (uploading) event.preventDefault();
  });
  input.addEventListener("change", () => chooseFile(input.files[0]));

  for (const eventName of ["dragenter", "dragover", "dragleave", "drop"]) {
    dropZone.addEventListener(eventName, event => {
      event.preventDefault();
      if (uploading || outcomeUnknown || completed) return;
      dropZone.classList.toggle("is-dragging", eventName === "dragenter" || eventName === "dragover");
      if (eventName === "drop") {
        const files = event.dataTransfer.files;
        if (files.length !== 1) {
          input.value = "";
          file = null;
          showSelection("", "No file selected.");
          showError("Choose one document at a time.");
          setBusy(false);
        } else {
          input.value = "";
          chooseFile(files[0]);
        }
      }
    });
  }
  // Prevent the browser from navigating to a dropped file outside the drop zone.
  dialog.addEventListener("dragover", event => event.preventDefault());
  dialog.addEventListener("drop", event => event.preventDefault());

  checkList.addEventListener("click", () => {
    dialog.close();
    onCheckList();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (uploading || outcomeUnknown || completed) return;
    const validationError = validateUploadFile(file);
    if (validationError) {
      showError(validationError);
      return;
    }
    showError(null);
    showSelection(file.name, "Uploading and analysing…");
    setBusy(true);

    let savedDocument;
    try {
      savedDocument = await uploadDocument(file);
      completed = true;
    } catch (error) {
      outcomeUnknown = Boolean(error.outcomeUnknown);
      cancel.textContent = outcomeUnknown ? "Close" : "Cancel";
      showSelection(file.name, outcomeUnknown ? "Upload not confirmed" : "Upload failed");
      showError(error.message);
      checkList.hidden = !outcomeUnknown;
      if (outcomeUnknown) checkList.focus();
    } finally {
      setBusy(false);
    }
    if (savedDocument) {
      description.hidden = true;
      dropZone.hidden = true;
      showSelection(savedDocument.filename, "Document uploaded");
      cancel.textContent = "Done";
      cancel.classList.add("button-primary");
      cancel.focus();
      onUploaded(savedDocument);
    }
  });
}
