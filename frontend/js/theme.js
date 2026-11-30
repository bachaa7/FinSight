const STORAGE_KEY = "finsight.theme";
const THEMES = ["light", "dark", "system"];

export function initializeTheme(select) {
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  let selectedTheme = "light";

  // Theme persistence is optional: the interface still works if storage is blocked.
  try {
    const savedTheme = localStorage.getItem(STORAGE_KEY);
    if (THEMES.includes(savedTheme)) selectedTheme = savedTheme;
  } catch {
    // Keep the default appearance in private or restricted browser contexts.
  }

  function applyTheme() {
    document.documentElement.dataset.theme = selectedTheme === "system"
      ? (systemTheme.matches ? "dark" : "light")
      : selectedTheme;
  }

  select.value = selectedTheme;
  applyTheme();
  select.addEventListener("change", () => {
    selectedTheme = THEMES.includes(select.value) ? select.value : "light";
    applyTheme();
    try {
      localStorage.setItem(STORAGE_KEY, selectedTheme);
    } catch {
      // Saving a preference must not prevent switching the appearance.
    }
  });
  systemTheme.addEventListener("change", applyTheme);
}
