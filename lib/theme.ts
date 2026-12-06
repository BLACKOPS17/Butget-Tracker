export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "budget-tracker-theme";
export const THEME_CHANGE_EVENT = "budget-theme-change";

export const THEME_COLORS: Record<ThemeMode, string> = {
  light: "#eef3fb",
  dark: "#070b14",
};

/**
 * Synchronous pre-hydration script so the saved Light/Dark theme (or OS
 * preference fallback) is applied to <html> before the first paint.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k="${THEME_STORAGE_KEY}";var s=localStorage.getItem(k);var m=s==="light"||s==="dark"?s:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");var d=document.documentElement;d.classList.toggle("dark",m==="dark");d.style.colorScheme=m;}catch(e){}})();`;

/**
 * Applies the selected theme class, color-scheme, and PWA theme-color meta tag.
 */
export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;

  const metaTags = document.querySelectorAll('meta[name="theme-color"]');
  for (const meta of metaTags) {
    meta.setAttribute("content", THEME_COLORS[theme]);
  }
}
