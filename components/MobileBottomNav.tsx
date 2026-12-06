"use client";

export type MobileTab = "expenses" | "rapido" | "leave" | "summary" | "more";

interface MobileBottomNavProps {
  activeTab: MobileTab;
  showRapido: boolean;
  showLeaves: boolean;
  onSelectTab: (tab: MobileTab) => void;
}

interface TabConfig {
  id: MobileTab;
  label: string;
  accent: "blue" | "yellow" | "red";
}

function TabIcon({ id }: { id: MobileTab }) {
  switch (id) {
    case "expenses":
      return (
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
          />
        </svg>
      );
    case "rapido":
      return (
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 10V3L4 14h7v7l9-11h-7z"
          />
        </svg>
      );
    case "leave":
      return (
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      );
    case "summary":
      return (
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z"
          />
        </svg>
      );
    case "more":
      return (
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 6h16M4 12h16M4 18h16"
          />
        </svg>
      );
  }
}

/**
 * Instagram-style floating bottom pill dock shown only on mobile (< md).
 * Dynamically surfaces yellow Rapido and red Leave tabs when toggled ON.
 */
export function MobileBottomNav({
  activeTab,
  showRapido,
  showLeaves,
  onSelectTab,
}: MobileBottomNavProps) {
  const tabs: TabConfig[] = [{ id: "expenses", label: "Expenses", accent: "blue" }];

  if (showRapido) {
    tabs.push({ id: "rapido", label: "Rapido", accent: "yellow" });
  }
  if (showLeaves) {
    tabs.push({ id: "leave", label: "Leave", accent: "red" });
  }

  tabs.push({ id: "summary", label: "Summary", accent: "blue" });
  tabs.push({ id: "more", label: "More", accent: "blue" });

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-40 pb-[env(safe-area-inset-bottom)] md:hidden">
      <nav
        aria-label="Mobile Navigation"
        className="glass-dock pointer-events-auto mx-auto flex max-w-md items-center justify-around gap-1 rounded-2xl px-1.5 py-1.5"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const activeClasses =
            tab.accent === "yellow"
              ? "bg-amber-400/25 text-amber-900 ring-1 ring-amber-400/40 dark:bg-amber-400/20 dark:text-yellow-300 dark:ring-amber-300/30"
              : tab.accent === "red"
                ? "bg-rose-500/15 text-rose-700 ring-1 ring-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300 dark:ring-rose-400/30"
                : "bg-white/80 text-blue-600 shadow-sm ring-1 ring-white/80 dark:bg-white/12 dark:text-blue-300 dark:ring-white/15";

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-semibold transition ${
                isActive
                  ? activeClasses
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {tab.accent === "yellow" && (
                <span className="absolute right-2.5 top-1 h-1.5 w-1.5 rounded-full bg-yellow-500" />
              )}
              {tab.accent === "red" && (
                <span className="absolute right-2.5 top-1 h-1.5 w-1.5 rounded-full bg-red-600" />
              )}
              <TabIcon id={tab.id} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
