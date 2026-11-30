import { analyseTextSentiment, classifyText } from "./api.js?v=5";
import { renderClassification, renderSentiment } from "./analysis-results.js";
import { formatNumber } from "./document-format.js";
import { initializeTheme } from "./theme.js";

const MAX_CHARACTERS = 20000;
const form = document.querySelector("#text-analysis-form");
const input = document.querySelector("#analysis-input");
const submit = document.querySelector("#analyse-button");
const count = document.querySelector("#analysis-character-count");
const inputError = document.querySelector("#analysis-input-error");
const status = document.querySelector("#analysis-status");
const panels = document.querySelector("#analysis-panels");
let analysing = false;

function updateInput() {
  // Python counts Unicode characters, while JavaScript .length counts UTF-16 units.
  let length = 0;
  for (const character of input.value) length += 1;

  const tooLong = length > MAX_CHARACTERS;
  count.textContent = `${formatNumber(length)} / ${formatNumber(MAX_CHARACTERS)} characters`;
  count.classList.toggle("is-over-limit", tooLong);
  input.setAttribute("aria-invalid", String(tooLong));
  inputError.hidden = !tooLong;
  inputError.textContent = tooLong ? "Shorten the text to 20,000 characters or fewer." : "";
  const valid = !tooLong && Boolean(input.value.trim());
  submit.disabled = analysing || !valid;
  return valid;
}

async function loadResult(panel, request, render, text) {
  const message = document.querySelector(`#${panel}-status`);
  const output = document.querySelector(`#${panel}-output`);
  output.hidden = true;
  message.classList.remove("is-error");
  message.textContent = "Analysing…";
  try {
    render(await request(text));
    output.hidden = false;
    message.textContent = "";
  } catch (error) {
    message.classList.add("is-error");
    message.textContent = error.message;
  }
}

input.addEventListener("input", () => {
  updateInput();
  panels.hidden = true;
  status.textContent = "Results will appear here.";
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (analysing || !updateInput()) return;

  const text = input.value;
  analysing = true;
  input.readOnly = true;
  submit.disabled = true;
  submit.textContent = "Analysing…";
  status.textContent = "";
  panels.hidden = false;
  try {
    await Promise.all([
      loadResult("classification", classifyText, renderClassification, text),
      loadResult("sentiment", analyseTextSentiment, renderSentiment, text),
    ]);
  } finally {
    analysing = false;
    input.readOnly = false;
    submit.textContent = "Analyse text";
    updateInput();
  }
});

initializeTheme(document.querySelector("#theme-select"));
updateInput();
