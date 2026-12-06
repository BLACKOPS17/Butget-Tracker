"use client";

import { useTheme } from "@/hooks/useTheme";

interface ThemeToggleProps {
  compact?: boolean;
}

function SunIcon() {
  return (
    <svg
      className="h-4 w-4 text-amber-400"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.9}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364 6.364l-1.414-1.414M7.05 7.05L5.636 5.636m12.728 0l-1.414 1.414M7.05 16.95l-1.414 1.414M16 12a4 4 0 11-8 0 4 4 0 018 0z"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      className="h-4 w-4 text-slate-700 dark:text-slate-200"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.9}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"
      />
    </svg>
  );
}

/**
 * Glass pill button for switching between Light and Dark themes.
 */
export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { mounted, isDark, toggleTheme } = useTheme();

  const label = !mounted ? "Theme" : isDark ? "Light" : "Dark";
  const ariaLabel = !mounted
    ? "Toggle color theme"
    : isDark
      ? "Switch to light mode"
      : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`glass-button inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-medium text-slate-700 transition active:scale-95 dark:text-slate-200 ${
        compact ? "h-8 w-8 p-0" : "px-2.5 py-1.5"
      }`}
    >
      {!mounted ? (
        <span className="h-3.5 w-3.5 rounded-full bg-slate-400/50" />
      ) : isDark ? (
        <SunIcon />
      ) : (
        <MoonIcon />
      )}
      {!compact && <span>{label}</span>}
    </button>
  );
}
