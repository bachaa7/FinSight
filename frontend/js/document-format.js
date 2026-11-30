const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const numberFormatter = new Intl.NumberFormat("en-GB");
const percentFormatter = new Intl.NumberFormat("en-GB", {
  style: "percent", maximumFractionDigits: 1,
});

export function documentPageUrl(id) {
  return `/static/document.html?id=${encodeURIComponent(id)}`;
}

export function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : dateFormatter.format(date);
}

export function formatNumber(value) {
  return numberFormatter.format(value);
}

export function formatProbability(value) {
  return percentFormatter.format(value);
}

export function sentimentName(label) {
  return label.charAt(0).toUpperCase() + label.slice(1);
}
