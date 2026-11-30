import { formatProbability, sentimentName } from "./document-format.js";

export function renderClassification(classification) {
  document.querySelector("#document-category").textContent = classification.label;
  document.querySelector("#document-confidence").textContent = formatProbability(classification.confidence);
  const predictions = classification.top_3.map(prediction => {
    const row = document.createElement("div");
    const name = document.createElement("dt");
    const probability = document.createElement("dd");
    name.textContent = prediction.label;
    probability.textContent = formatProbability(prediction.confidence);
    row.append(name, probability);
    return row;
  });
  document.querySelector("#top-predictions").replaceChildren(...predictions);
}

export function renderSentiment(sentiment) {
  const result = document.querySelector("#document-sentiment");
  const confidence = document.querySelector("#sentiment-confidence");
  const score = document.querySelector("#sentiment-score");
  result.classList.remove("sentiment-missing", "sentiment-positive", "sentiment-negative");
  if (!sentiment) {
    result.textContent = "Not analysed";
    result.classList.add("sentiment-missing");
    confidence.textContent = "";
    score.textContent = "";
    return;
  }
  const label = sentiment.label;
  result.textContent = sentimentName(label);
  if (label === "positive" || label === "negative") {
    result.classList.add(`sentiment-${label}`);
  }
  confidence.textContent = formatProbability(sentiment.confidence);
  score.textContent = `Sentiment score: ${sentiment.score.toFixed(2)}`;
}
