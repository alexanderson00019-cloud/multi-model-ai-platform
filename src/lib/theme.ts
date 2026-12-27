export type ThemeChoice = "system" | "light" | "dark";
const KEY = "parley-theme";

/** Kept as plain text because it runs before any bundle loads. */
export const THEME_SCRIPT = `(function(){var c;try{c=localStorage.getItem("${KEY}")}catch(e){}
var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
document.documentElement.dataset.theme=d?"dark":"light"})()`;

const listeners = new Set<() => void>();

export function readTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function apply() {
  const choice = readTheme();
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  listeners.forEach((listener) => listener());
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage is blocked: the choice lasts until the page reloads.
  }
  apply();
}

export function subscribeTheme(listener: () => void) {
  const media = matchMedia("(prefers-color-scheme: dark)");
  if (!listeners.size) media.addEventListener("change", apply);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) media.removeEventListener("change", apply);
  };
}
