/** Light or dark. It follows the device until someone picks one, then remembers the choice. */
const KEY = "briefready-theme";
const watchers = new Set<() => void>();

/** Runs in the page's head, before anything is painted, so the wrong theme never flashes. */
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem("${KEY}")}catch(e){}document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"})()`;

export const isDark = () => document.documentElement.dataset.theme === "dark";
function apply(dark: boolean) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  watchers.forEach((w) => w());
}
export function setDark(dark: boolean) {
  try { localStorage.setItem(KEY, dark ? "dark" : "light"); } catch { /* Private windows may refuse storage. */ }
  apply(dark);
}
/** The device switched theme. Someone's own choice wins. */
function follow(e: MediaQueryListEvent) {
  try { if (localStorage.getItem(KEY)) return; } catch { /* Nothing stored. */ }
  apply(e.matches);
}
export function watchTheme(fn: () => void) {
  const device = matchMedia("(prefers-color-scheme: dark)");
  if (!watchers.size) device.addEventListener("change", follow);
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
    if (!watchers.size) device.removeEventListener("change", follow);
  };
}
