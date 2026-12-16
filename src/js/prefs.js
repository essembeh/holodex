// Preferences in localStorage (spec 001 §3.2), theme applied on <html data-theme> (spec 001 §11).
const KEY = "holodex:v1:prefs";
const DEFAULTS = { lang: "auto", theme: "auto", mode: "card", tray: true, tutorial: false };
const darkQuery = matchMedia("(prefers-color-scheme: dark)");

export function loadPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Private mode or full: the preference only lasts for this visit
  }
}

let current = DEFAULTS.theme;

export function applyTheme(theme) {
  current = theme;
  const dark = theme === "dark" || (theme === "auto" && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#1f2430" : "#f3f1ec";
}

darkQuery.addEventListener("change", () => current === "auto" && applyTheme("auto"));
