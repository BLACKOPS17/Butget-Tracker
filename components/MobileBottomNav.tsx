"use client";

export type MobileTab =
  | "expenses"
  | "rapido"
  | "leave"
  | "dashboard"
  | "summary"
  | "more";

interface MobileBottomNavProps {
  activeTab: MobileTab;
  showRapido: boolean;
  showLeaves: boolean;
  onSelectTab: (tab: MobileTab) => void;
}

interface TabConfig {
  id: MobileTab;
  label: string;
  accent: "blue" | "yellow" | "red" | "cyan" | "emerald" | "violet";
}

const ACTIVE_CIRCLE_CLASSES: Record<TabConfig["accent"], string> = {
  blue: "bg-blue-600 text-white shadow-blue-600/40",
  yellow: "bg-amber-400 text-slate-950 shadow-amber-400/40",
  red: "bg-rose-500 text-white shadow-rose-500/40",
  cyan: "bg-cyan-500 text-white shadow-cyan-500/40",
  emerald: "bg-emerald-500 text-white shadow-emerald-500/40",
  violet: "bg-violet-600 text-white shadow-violet-600/40",
};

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
    case "dashboard":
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
            d="M4 19h16M7 16v-5m5 5V7m5 9v-3"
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

  tabs.push({ id: "dashboard", label: "Dashboard", accent: "cyan" });
  tabs.push({ id: "summary", label: "Summary", accent: "emerald" });
  tabs.push({ id: "more", label: "More", accent: "violet" });

  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === activeTab)
  );
  const activeTabConfig = tabs[activeIndex] ?? tabs[0];

  const circleAccentClasses = ACTIVE_CIRCLE_CLASSES[activeTabConfig.accent];

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-40 pb-[env(safe-area-inset-bottom)] md:hidden">
      <nav
        aria-label="Mobile Navigation"
        className="pointer-events-auto relative mx-auto flex h-[60px] max-w-md items-center"
      >
        {/* Dock background with smooth sliding semicircular notch */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl shadow-[0_14px_36px_-8px_rgba(15,23,42,0.28)] dark:shadow-[0_16px_40px_-8px_rgba(0,0,0,0.75)]"
        >
          <div
            className="absolute inset-y-0 flex items-stretch transition-[left] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
            style={{
              left: `${((activeIndex + 0.5) / tabs.length) * 100}%`,
              transform: "translateX(-50%)",
            }}
          >
            <div className="h-full w-[600px] shrink-0 bg-white/95 dark:bg-[#141926]/95" />
            <svg
              width="96"
              height="60"
              viewBox="0 0 96 60"
              preserveAspectRatio="none"
              className="h-full w-[96px] shrink-0 fill-white/95 dark:fill-[#141926]/95"
            >
              <path d="M0,0 C11,0 16,2 19,8 A29,29 0 0,0 77,8 C80,2 85,0 96,0 L96,60 L0,60 Z" />
            </svg>
            <div className="h-full w-[600px] shrink-0 bg-white/95 dark:bg-[#141926]/95" />
          </div>
        </div>

        {/* Sliding raised circular active badge (44x44 centered at y=8) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 flex justify-center transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          style={{
            width: `${100 / tabs.length}%`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        >
          <div
            className={`-mt-[14px] h-11 w-11 rounded-full shadow-lg transition-colors duration-300 ${circleAccentClasses}`}
          />
        </div>

        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
              aria-label={tab.label}
              title={tab.label}
              className="relative z-20 flex h-full flex-1 items-center justify-center focus:outline-none"
            >
              {!isActive && tab.accent === "yellow" && (
                <span className="absolute right-3 top-2.5 h-1.5 w-1.5 rounded-full bg-yellow-500" />
              )}
              {!isActive && tab.accent === "red" && (
                <span className="absolute right-3 top-2.5 h-1.5 w-1.5 rounded-full bg-red-600" />
              )}
              <span
                className={`transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                  isActive
                    ? `-translate-y-[22px] scale-110 ${
                        tab.accent === "yellow" ? "text-slate-950" : "text-white"
                      }`
                    : "translate-y-0 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <TabIcon id={tab.id} />
              </span>
              <span className="sr-only">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
