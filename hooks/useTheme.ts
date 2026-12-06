"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  applyThemeToDocument,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  ThemeMode,
} from "@/lib/theme";

function readClientTheme(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

  const handleMediaChange = () => {
    // Follow system changes only when the user has not explicitly picked a theme.
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved !== "light" && saved !== "dark") {
        applyThemeToDocument(mediaQuery.matches ? "dark" : "light");
        onStoreChange();
      }
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    const next: ThemeMode =
      event.newValue === "light" || event.newValue === "dark"
        ? event.newValue
        : mediaQuery.matches
          ? "dark"
          : "light";
    applyThemeToDocument(next);
    onStoreChange();
  };

  const handleThemeChange = () => {
    onStoreChange();
  };

  mediaQuery.addEventListener("change", handleMediaChange);
  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange);

  return () => {
    mediaQuery.removeEventListener("change", handleMediaChange);
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange);
  };
}

function getServerSnapshot(): ThemeMode | null {
  return null;
}

/**
 * Syncs Light/Dark theme state with <html>, localStorage, and open tabs
 * without causing hydration mismatches or flash on load.
 */
export function useTheme() {
  const theme = useSyncExternalStore<ThemeMode | null>(
    subscribeTheme,
    readClientTheme,
    getServerSnapshot
  );

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage failures in private mode.
    }
    applyThemeToDocument(nextTheme);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    const current = readClientTheme();
    setTheme(current === "dark" ? "light" : "dark");
  }, [setTheme]);

  return {
    theme,
    isDark: theme === "dark",
    mounted: theme !== null,
    setTheme,
    toggleTheme,
  };
}
