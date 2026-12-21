"use client";

import Script from "next/script";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DashboardView } from "@/components/DashboardView";
import { ExpenseTable } from "@/components/ExpenseTable";
import { LeaveTrackerCard } from "@/components/LeaveTrackerCard";
import { LoginButton } from "@/components/LoginButton";
import { MobileBottomNav, MobileTab } from "@/components/MobileBottomNav";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { RapidoEarningsCard } from "@/components/RapidoEarningsCard";
import { SummaryCard } from "@/components/SummaryCard";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { useTheme } from "@/hooks/useTheme";
import {
  BudgetData,
  createEmptyMonthBudget,
  Expense,
  formatMonthLabel,
  getCurrentMonthKey,
  getMonthTotals,
  getNextMonthKey,
  getTodayDateKey,
  isValidMonthKey,
  LeaveEntry,
  RapidoEarning,
  sortMonthKeysDesc,
  validateBudgetData,
} from "@/lib/budget";
import {
  DriveApiError,
  DriveUserProfile,
  fetchDriveUserProfile,
  loadData,
  LoadBudgetResult,
  saveData,
} from "@/lib/drive";
import {
  downloadBudgetCsv,
  downloadBudgetJson,
  parseImportedBudgetJson,
} from "@/lib/exportImport";

interface SidebarToggleProps {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  accent?: "blue" | "yellow" | "red";
  onToggle: () => void;
}

const TOGGLE_ACCENT_CLASSES: Record<
  NonNullable<SidebarToggleProps["accent"]>,
  string
> = {
  blue: "border-transparent bg-blue-600 focus:ring-blue-500",
  yellow: "border-yellow-500/50 bg-yellow-400 dark:bg-yellow-500 focus:ring-yellow-500",
  red: "border-transparent bg-red-600 focus:ring-red-500",
};

function SidebarToggle({
  id,
  label,
  hint,
  checked,
  accent = "blue",
  onToggle,
}: SidebarToggleProps) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-white/10">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-200"
        >
          {label}
        </label>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 dark:focus:ring-offset-slate-900 ${
          checked
            ? TOGGLE_ACCENT_CLASSES[accent]
            : "border-slate-300/80 bg-slate-300/60 focus:ring-slate-400 dark:border-white/15 dark:bg-white/12"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Home() {
  const {
    token,
    isReady,
    isSigningIn,
    authError,
    sessionExpired,
    initGoogle,
    handleScriptError,
    signIn,
    signOut,
    handleSessionExpired,
    clearAuthError,
  } = useGoogleAuth();

  const { canInstall, isStandalone, isIOS, promptInstall } = usePwaInstall();
  const { isDark, mounted: themeMounted, toggleTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [budget, setBudget] = useState<BudgetData>({ months: {} });
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [todayDateKey, setTodayDateKey] = useState<string>("");
  const [newMonthInput, setNewMonthInput] = useState<string>("");
  const [mobileTab, setMobileTab] = useState<MobileTab>("expenses");
  const [desktopView, setDesktopView] = useState<"tracker" | "dashboard">(
    "tracker"
  );
  const [rapidoToggleByMonth, setRapidoToggleByMonth] = useState<
    Record<string, boolean>
  >({});
  const [leaveToggleByMonth, setLeaveToggleByMonth] = useState<
    Record<string, boolean>
  >({});
  const [monthError, setMonthError] = useState<string | null>(null);
  const [driveFileId, setDriveFileId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<DriveUserProfile | null>(null);
  const latestBudgetRef = useRef(budget);

  useEffect(() => {
    latestBudgetRef.current = budget;
  }, [budget]);

  const monthKeys = useMemo(
    () => sortMonthKeysDesc(Object.keys(budget.months)),
    [budget.months]
  );

  const budgetSizeLabel = useMemo(() => {
    const bytes = new TextEncoder().encode(
      JSON.stringify(budget, null, 2)
    ).length;
    return formatByteSize(bytes);
  }, [budget]);

  const activeMonthKey =
    selectedMonth && budget.months[selectedMonth]
      ? selectedMonth
      : monthKeys[0] ?? "";

  const activeMonthBudget = activeMonthKey
    ? budget.months[activeMonthKey] ?? createEmptyMonthBudget()
    : createEmptyMonthBudget();

  // Smart default: show Rapido automatically for months that already have entries,
  // or follow the user's manual toggle state for that month.
  const showRapido = activeMonthKey
    ? (rapidoToggleByMonth[activeMonthKey] ??
      activeMonthBudget.rapidoEarnings.length > 0)
    : false;

  // Leave section starts OFF by default and only displays when explicitly clicked ON
  const showLeaves = activeMonthKey
    ? Boolean(leaveToggleByMonth[activeMonthKey])
    : false;

  const effectiveMobileTab: MobileTab =
    (mobileTab === "rapido" && !showRapido) ||
    (mobileTab === "leave" && !showLeaves)
      ? "expenses"
      : mobileTab;

  const {
    totalCash: activeTotalCash,
    balance: activeBalance,
    pendingExpenses: activePendingExpenses,
  } = getMonthTotals(
      activeMonthBudget.salary,
      activeMonthBudget.extra,
      activeMonthBudget.expenses,
      activeMonthBudget.rapidoEarnings,
      showRapido
    );

  const defaultRapidoDate =
    activeMonthKey && todayDateKey.startsWith(`${activeMonthKey}-`)
      ? todayDateKey
      : isValidMonthKey(activeMonthKey)
        ? `${activeMonthKey}-01`
        : todayDateKey;

  const validationErrors = useMemo(() => validateBudgetData(budget), [budget]);

  const resetLocalState = useCallback(() => {
    setBudget({ months: {} });
    setSelectedMonth("");
    setTodayDateKey("");
    setNewMonthInput("");
    setRapidoToggleByMonth({});
    setLeaveToggleByMonth({});
    setMobileTab("expenses");
    setMonthError(null);
    setDriveFileId(null);
    setHasUnsavedChanges(false);
    setDriveError(null);
    setStatusMessage(null);
    setUserProfile(null);
  }, []);

  const handleDriveFailure = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof DriveApiError && err.status === 401) {
        resetLocalState();
        handleSessionExpired();
        return;
      }

      setDriveError(err instanceof Error ? err.message : fallbackMessage);
    },
    [handleSessionExpired, resetLocalState]
  );

  // Warn the user before leaving/refreshing if there are unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  const applyDriveLoadResult = useCallback((result: LoadBudgetResult) => {
    const loadedKeys = sortMonthKeysDesc(Object.keys(result.data.months));
    const currentMonth = getCurrentMonthKey();
    const defaultMonth = result.data.months[currentMonth]
      ? currentMonth
      : loadedKeys[0] ?? currentMonth;

    setBudget(result.data);
    setSelectedMonth(defaultMonth);
    setTodayDateKey(getTodayDateKey());
    setNewMonthInput(getNextMonthKey(loadedKeys[0] ?? defaultMonth));
    setRapidoToggleByMonth({});
    setLeaveToggleByMonth({});
    setDriveFileId(result.fileId);
    setHasUnsavedChanges(false);

    if (result.created) {
      setStatusMessage(
        `Created budget.json in your Google Drive starting with ${formatMonthLabel(defaultMonth)}.`
      );
    } else if (result.migrated) {
      setStatusMessage(
        `Migrated your legacy budget.json into ${formatMonthLabel(defaultMonth)}. Click "Save to Drive" to update the file format.`
      );
    }
  }, []);

  // Automatically load budget.json whenever a user signs in
  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;

    async function fetchDriveBudget(accessToken: string) {
      setIsLoading(true);
      setDriveError(null);
      setStatusMessage(null);
      setMonthError(null);

      try {
        const [budgetResult, profileResult] = await Promise.allSettled([
          loadData(accessToken),
          fetchDriveUserProfile(accessToken),
        ]);

        if (cancelled) return;

        if (profileResult.status === "fulfilled") {
          setUserProfile(profileResult.value);
        }

        if (budgetResult.status === "fulfilled") {
          applyDriveLoadResult(budgetResult.value);
        } else {
          handleDriveFailure(
            budgetResult.reason,
            "Failed to load budget.json."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchDriveBudget(token);

    return () => {
      cancelled = true;
    };
  }, [token, applyDriveLoadResult, handleDriveFailure]);

  function handleSignOut() {
    if (
      hasUnsavedChanges &&
      !window.confirm(
        "You have unsaved changes that have not been saved to Google Drive. Sign out anyway?"
      )
    ) {
      return;
    }

    signOut();
    resetLocalState();
  }

  async function reloadFromDrive(confirmIfDirty: boolean) {
    if (!token) return;
    if (
      confirmIfDirty &&
      hasUnsavedChanges &&
      !window.confirm(
        "Reloading from Google Drive will discard your unsaved local edits. Continue?"
      )
    ) {
      return;
    }

    setIsLoading(true);
    setDriveError(null);
    setStatusMessage(null);
    setMonthError(null);

    try {
      const [budgetResult, profileResult] = await Promise.allSettled([
        loadData(token),
        fetchDriveUserProfile(token),
      ]);

      if (profileResult.status === "fulfilled") {
        setUserProfile(profileResult.value);
      }

      if (budgetResult.status === "fulfilled") {
        applyDriveLoadResult(budgetResult.value);
      } else {
        handleDriveFailure(budgetResult.reason, "Failed to load budget.json.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  function handleAddMonth(e: React.FormEvent) {
    e.preventDefault();
    const candidate = newMonthInput.trim();

    if (!isValidMonthKey(candidate)) {
      setMonthError("Please enter a valid month (YYYY-MM).");
      return;
    }

    if (budget.months[candidate]) {
      setMonthError(`Month ${candidate} already exists.`);
      setSelectedMonth(candidate);
      return;
    }

    setBudget((prev) => ({
      ...prev,
      months: {
        ...prev.months,
        [candidate]: createEmptyMonthBudget(),
      },
    }));
    setSelectedMonth(candidate);
    setNewMonthInput(getNextMonthKey(candidate));
    setMonthError(null);
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function updateActiveMonthCash(patch: { salary?: number; extra?: number }) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: { ...current, ...patch },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleAddExpense(expense: Omit<Expense, "id">) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      const nextNumericId =
        current.expenses.reduce((max, item) => {
          const num = Number(item.id);
          return Number.isInteger(num) && num > max ? num : max;
        }, 0) + 1;

      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            expenses: [
              ...current.expenses,
              { id: String(nextNumericId), ...expense },
            ],
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleAddExpensesBulk(newExpenses: Omit<Expense, "id">[]) {
    if (!activeMonthKey || newExpenses.length === 0) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      const nextNumericId =
        current.expenses.reduce((max, item) => {
          const num = Number(item.id);
          return Number.isInteger(num) && num > max ? num : max;
        }, 0) + 1;

      const itemsWithIds: Expense[] = newExpenses.map((expense, index) => ({
        id: String(nextNumericId + index),
        ...expense,
      }));

      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            expenses: [...current.expenses, ...itemsWithIds],
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(
      `Added ${newExpenses.length} ${newExpenses.length === 1 ? "expense" : "expenses"} to ${formatMonthLabel(activeMonthKey)}. Click "Save to Drive" to sync.`
    );
  }

  function handleUpdateExpense(id: string, updated: Partial<Expense>) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            expenses: current.expenses.map((item) =>
              item.id === id ? { ...item, ...updated } : item
            ),
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleDeleteExpense(id: string) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            expenses: current.expenses.filter((item) => item.id !== id),
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleAddRapidoEarning(entry: Omit<RapidoEarning, "id">) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      const nextNumericId =
        current.rapidoEarnings.reduce((max, item) => {
          const num = Number(item.id);
          return Number.isInteger(num) && num > max ? num : max;
        }, 0) + 1;

      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            rapidoEarnings: [
              ...current.rapidoEarnings,
              { id: String(nextNumericId), ...entry },
            ],
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleUpdateRapidoEarning(
    id: string,
    updated: Partial<RapidoEarning>
  ) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            rapidoEarnings: current.rapidoEarnings.map((item) =>
              item.id === id ? { ...item, ...updated } : item
            ),
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleDeleteRapidoEarning(id: string) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            rapidoEarnings: current.rapidoEarnings.filter(
              (item) => item.id !== id
            ),
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleAddLeave(entry: Omit<LeaveEntry, "id">) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      const nextNumericId =
        current.leaves.reduce((max, item) => {
          const num = Number(item.id);
          return Number.isInteger(num) && num > max ? num : max;
        }, 0) + 1;

      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            leaves: [...current.leaves, { id: String(nextNumericId), ...entry }],
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleUpdateLeave(id: string, updated: Partial<LeaveEntry>) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            leaves: current.leaves.map((item) =>
              item.id === id ? { ...item, ...updated } : item
            ),
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  function handleDeleteLeave(id: string) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: {
            ...current,
            leaves: current.leaves.filter((item) => item.id !== id),
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusMessage(null);
  }

  const handleSave = useCallback(async () => {
    if (!token) return;

    if (validationErrors.length > 0) {
      setDriveError(
        `Please fix validation errors before saving: ${validationErrors[0]}`
      );
      return;
    }

    const snapshot = budget;
    setIsSaving(true);
    setDriveError(null);
    setStatusMessage(null);

    try {
      const result = await saveData(token, snapshot, driveFileId);
      setDriveFileId(result.fileId);
      if (latestBudgetRef.current === snapshot) {
        setHasUnsavedChanges(false);
        setStatusMessage("Saved to Google Drive (budget.json).");
      }
    } catch (err) {
      handleDriveFailure(err, "Failed to save budget.json.");
    } finally {
      setIsSaving(false);
    }
  }, [token, validationErrors, budget, driveFileId, handleDriveFailure]);

  // Auto-save to Google Drive shortly after any valid change (debounced).
  useEffect(() => {
    if (
      !token ||
      !hasUnsavedChanges ||
      isLoading ||
      isSaving ||
      monthKeys.length === 0 ||
      validationErrors.length > 0 ||
      driveError
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void handleSave();
    }, 800);

    return () => window.clearTimeout(timer);
  }, [
    token,
    hasUnsavedChanges,
    isLoading,
    isSaving,
    monthKeys.length,
    validationErrors.length,
    driveError,
    handleSave,
  ]);

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (
      hasUnsavedChanges &&
      !window.confirm(
        "Importing will replace your current unsaved data in memory (Drive will not be updated until you click Save to Drive). Continue?"
      )
    ) {
      return;
    }

    setDriveError(null);
    setMonthError(null);

    try {
      const text = await file.text();
      const imported = parseImportedBudgetJson(text);
      const importedKeys = sortMonthKeysDesc(Object.keys(imported.data.months));
      const currentMonth = getCurrentMonthKey();
      const defaultMonth = imported.data.months[currentMonth]
        ? currentMonth
        : importedKeys[0] ?? currentMonth;

      setBudget(imported.data);
      setSelectedMonth(defaultMonth);
      setTodayDateKey(getTodayDateKey());
      setNewMonthInput(getNextMonthKey(importedKeys[0] ?? defaultMonth));
      setRapidoToggleByMonth({});
      setLeaveToggleByMonth({});
      setHasUnsavedChanges(true);
      setStatusMessage(
        imported.migrated
          ? `Imported legacy JSON into ${formatMonthLabel(defaultMonth)}. Click "Save to Drive" to store it in Google Drive.`
          : `Imported ${importedKeys.length} ${importedKeys.length === 1 ? "month" : "months"} from JSON. Click "Save to Drive" to sync to Google Drive.`
      );
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : "Failed to import JSON file."
      );
    }
  }

  return (
    <div className="relative isolate min-h-screen text-slate-900 dark:text-slate-100">
      {/* Ambient background glow mesh so frosted glass cards have soft depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#eef3fb] transition-colors duration-300 dark:bg-[#070b14]"
      >
        <div className="absolute -left-24 -top-28 h-80 w-80 rounded-full bg-emerald-400/25 blur-3xl dark:bg-emerald-500/18 sm:h-[28rem] sm:w-[28rem]" />
        <div className="absolute -right-20 top-16 h-80 w-80 rounded-full bg-sky-400/25 blur-3xl dark:bg-blue-500/20 sm:h-[28rem] sm:w-[28rem]" />
        <div className="absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl dark:bg-indigo-500/16 sm:h-96 sm:w-96" />
      </div>

      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={initGoogle}
        onError={handleScriptError}
      />

      {/* Sticky minimal glass top bar */}
      <header className="glass-header sticky top-0 z-30">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">
              Budget Tracker
            </h1>
            {token && !isLoading && monthKeys.length > 0 && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm ${
                  hasUnsavedChanges
                    ? "bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/25 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-400/25"
                    : "bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-400/25"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    hasUnsavedChanges ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                <span className="hidden sm:inline">
                  {hasUnsavedChanges ? "Unsaved changes" : "Saved"}
                </span>
                <span className="sm:hidden">
                  {hasUnsavedChanges ? "Unsaved" : "Saved"}
                </span>
              </span>
            )}
            {token && !isLoading && monthKeys.length > 0 && (
              <span
                title="Current size of budget.json in Google Drive"
                className="inline-flex shrink-0 items-center rounded-full bg-slate-500/10 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600 ring-1 ring-slate-400/25 dark:bg-white/10 dark:text-slate-300 dark:ring-white/15"
              >
                <span className="hidden sm:inline">
                  budget.json · {budgetSizeLabel}
                </span>
                <span className="sm:hidden">{budgetSizeLabel}</span>
              </span>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />

          {/* Compact Mobile Header Actions (< md) */}
          <div className="flex shrink-0 items-center gap-2 md:hidden">
            <ThemeToggle compact />
            {token ? (
              <>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || isLoading || monthKeys.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/90 px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-emerald-600/25 backdrop-blur-sm transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSaving && (
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  {isSaving ? "Saving..." : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileTab("more")}
                  title={
                    userProfile
                      ? [userProfile.displayName, userProfile.emailAddress]
                          .filter(Boolean)
                          .join(" — ")
                      : "Account & Tools"
                  }
                  aria-label="Open Google account and tools"
                  className="rounded-full p-0.5 transition active:scale-95"
                >
                  <ProfileAvatar user={userProfile} size={28} />
                </button>
              </>
            ) : (
              <LoginButton
                isSignedIn={false}
                isReady={isReady}
                isSigningIn={isSigningIn}
                onSignIn={signIn}
                onSignOut={handleSignOut}
              />
            )}
          </div>

          {/* Full Desktop Header Actions (>= md) */}
          <div className="hidden flex-wrap items-center gap-2 md:flex">
            {token && !isLoading && monthKeys.length > 0 && (
              <div
                role="tablist"
                aria-label="Desktop View"
                className="flex items-center rounded-xl bg-slate-900/5 p-0.5 ring-1 ring-slate-300/40 dark:bg-white/5 dark:ring-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={desktopView === "tracker"}
                  onClick={() => setDesktopView("tracker")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    desktopView === "tracker"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  Tracker
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={desktopView === "dashboard"}
                  onClick={() => setDesktopView("dashboard")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    desktopView === "dashboard"
                      ? "bg-cyan-500 text-white shadow-sm shadow-cyan-500/30"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 19h16M7 16v-5m5 5V7m5 9v-3"
                    />
                  </svg>
                  Dashboard
                </button>
              </div>
            )}
            <ThemeToggle />
            {canInstall && !isStandalone && (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="glass-button rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition dark:text-slate-200"
              >
                Install App
              </button>
            )}
            {token && (
              <>
                <button
                  type="button"
                  onClick={() => void reloadFromDrive(true)}
                  disabled={isLoading || isSaving}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white/60 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  {isLoading ? "Loading..." : "Reload"}
                </button>
                <button
                  type="button"
                  onClick={() => downloadBudgetJson(budget)}
                  disabled={isLoading || monthKeys.length === 0}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white/60 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => downloadBudgetCsv(budget)}
                  disabled={isLoading || monthKeys.length === 0}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white/60 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white/60 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  Import JSON
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || isLoading || monthKeys.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/90 px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-emerald-600/25 backdrop-blur-sm transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSaving && (
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  {isSaving ? "Saving..." : "Save to Drive"}
                </button>
              </>
            )}
            <LoginButton
              isSignedIn={Boolean(token)}
              isReady={isReady}
              isSigningIn={isSigningIn}
              user={userProfile}
              onSignIn={signIn}
              onSignOut={handleSignOut}
            />
          </div>
        </div>
      </header>

      <main className="flex w-full flex-col gap-4 px-4 py-4 pb-24 sm:px-6 md:pb-6">
        {authError && (
          <div
            role="alert"
            className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-sm backdrop-blur-md ${
              sessionExpired
                ? "border-amber-400/40 bg-amber-500/12 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
                : "border-red-400/40 bg-red-500/12 text-red-800 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300"
            }`}
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-xs font-medium underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {driveError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/40 bg-red-500/12 p-3 text-sm text-red-800 backdrop-blur-md dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300"
          >
            <span>{driveError}</span>
            <div className="flex items-center gap-3">
              {token && !isLoading && (
                <button
                  type="button"
                  onClick={() => void reloadFromDrive(false)}
                  className="text-xs font-semibold underline hover:opacity-80"
                >
                  Retry Load
                </button>
              )}
              <button
                type="button"
                onClick={() => setDriveError(null)}
                className="text-xs font-medium underline opacity-80 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/40 bg-emerald-500/12 p-3 text-sm text-emerald-800 backdrop-blur-md dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300">
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-xs font-medium underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {!token ? (
          <section className="glass-surface mx-auto mt-8 w-full max-w-lg rounded-2xl p-8 text-center">
            <h2 className="text-lg font-semibold">
              {sessionExpired
                ? "Your Google session expired"
                : "Sign in to manage your budget"}
            </h2>
            <p className="mx-auto mt-2 text-sm text-slate-600 dark:text-slate-300">
              Your data stays inside{" "}
              <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs ring-1 ring-slate-200/80 dark:bg-white/10 dark:ring-white/10">
                budget.json
              </code>{" "}
              in your personal Google Drive. No backend server or database is
              used.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <LoginButton
                isSignedIn={false}
                isReady={isReady}
                isSigningIn={isSigningIn}
                onSignIn={signIn}
                onSignOut={handleSignOut}
              />
              {canInstall && !isStandalone && (
                <button
                  type="button"
                  onClick={() => void promptInstall()}
                  className="glass-button rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-700 transition dark:text-slate-200"
                >
                  Install App
                </button>
              )}
            </div>
          </section>
        ) : isLoading ? (
          <section className="glass-surface flex flex-col items-center justify-center gap-3 rounded-2xl p-10 text-center text-sm text-slate-600 dark:text-slate-300">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            <span>Loading budget.json from your Google Drive...</span>
          </section>
        ) : monthKeys.length === 0 ? (
          <section className="glass-surface rounded-2xl p-8 text-center text-sm text-slate-600 dark:text-slate-300">
            Could not load budget months. Click Reload above to try again.
          </section>
        ) : (
          <>
            {/* Mobile Quick Balance Strip (< md) */}
            <div className="glass-surface flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs md:hidden">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {formatMonthLabel(activeMonthKey)}
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                  {`Earned: ${activeTotalCash.toFixed(2)}`}
                </span>
                {activePendingExpenses > 0 && (
                  <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                    {`Pending: ${activePendingExpenses.toFixed(2)}`}
                  </span>
                )}
                <span
                  className={`font-bold tabular-nums ${
                    activeBalance < 0
                      ? "text-red-600 dark:text-red-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {`Balance: ${activeBalance.toFixed(2)}`}
                </span>
              </div>
            </div>

            {/* Dashboard Flowchart & Graphs (desktop top menu / mobile bottom tab) */}
            <div
              className={`${
                effectiveMobileTab === "dashboard" ? "block" : "hidden"
              } ${desktopView === "dashboard" ? "md:block" : "md:hidden"}`}
            >
              <DashboardView
                budget={budget}
                monthKeys={monthKeys}
                activeMonthKey={activeMonthKey}
                showRapido={showRapido}
                onSelectMonth={(key) => {
                  setSelectedMonth(key);
                  setMonthError(null);
                }}
              />
            </div>

            <div
              className={`${
                effectiveMobileTab === "dashboard" ? "hidden" : "grid"
              } ${
                desktopView === "dashboard" ? "md:hidden" : "md:grid"
              } grid-cols-1 gap-4 md:grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]`}
            >
              {/* Left main area: Expense table, Rapido earnings & Leave notes */}
              <div className="order-2 min-w-0 space-y-4 lg:order-1">
                <div
                  className={
                    effectiveMobileTab === "expenses"
                      ? "block"
                      : "hidden md:block"
                  }
                >
                  <ExpenseTable
                    key={activeMonthKey}
                    expenses={activeMonthBudget.expenses}
                    defaultDate={defaultRapidoDate}
                    onAddExpense={handleAddExpense}
                    onAddExpensesBulk={handleAddExpensesBulk}
                    onUpdateExpense={handleUpdateExpense}
                    onDeleteExpense={handleDeleteExpense}
                  />
                </div>
                {showRapido && (
                  <div
                    className={
                      effectiveMobileTab === "rapido"
                        ? "block"
                        : "hidden md:block"
                    }
                  >
                    <RapidoEarningsCard
                      key={`rapido-${activeMonthKey}`}
                      earnings={activeMonthBudget.rapidoEarnings}
                      defaultDate={defaultRapidoDate}
                      onAddEarning={handleAddRapidoEarning}
                      onUpdateEarning={handleUpdateRapidoEarning}
                      onDeleteEarning={handleDeleteRapidoEarning}
                    />
                  </div>
                )}
                {showLeaves && (
                  <div
                    className={
                      effectiveMobileTab === "leave"
                        ? "block"
                        : "hidden md:block"
                    }
                  >
                    <LeaveTrackerCard
                      key={`leave-${activeMonthKey}`}
                      leaves={activeMonthBudget.leaves}
                      defaultDate={defaultRapidoDate}
                      onAddLeave={handleAddLeave}
                      onUpdateLeave={handleUpdateLeave}
                      onDeleteLeave={handleDeleteLeave}
                    />
                  </div>
                )}

                {/* Mobile More / Drive Tools View (< md) */}
                {effectiveMobileTab === "more" && (
                  <section className="glass-surface divide-y divide-slate-200/60 overflow-hidden rounded-2xl dark:divide-white/10 md:hidden">
                    <div className="p-4">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Drive &amp; Backup Tools
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Manage your Google Drive budget.json and appearance
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-slate-800 transition hover:bg-white/45 dark:text-slate-200 dark:hover:bg-white/[0.05]"
                    >
                      <span>Appearance</span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {themeMounted
                          ? isDark
                            ? "Dark · Switch to Light"
                            : "Light · Switch to Dark"
                          : "Theme"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void reloadFromDrive(true)}
                      disabled={isLoading || isSaving}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-slate-800 transition hover:bg-white/45 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-white/[0.05]"
                    >
                      <span>Reload from Google Drive</span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {isLoading ? "Loading..." : "Reload"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadBudgetJson(budget)}
                      disabled={isLoading || monthKeys.length === 0}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-slate-800 transition hover:bg-white/45 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-white/[0.05]"
                    >
                      <span>
                        Export backup (.json)
                        <span className="ml-1.5 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({budgetSizeLabel})
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        Export JSON
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadBudgetCsv(budget)}
                      disabled={isLoading || monthKeys.length === 0}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-slate-800 transition hover:bg-white/45 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-white/[0.05]"
                    >
                      <span>Export spreadsheet (.csv)</span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        Export CSV
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isLoading}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-slate-800 transition hover:bg-white/45 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-white/[0.05]"
                    >
                      <span>Import backup (.json)</span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        Import JSON
                      </span>
                    </button>
                    {canInstall && !isStandalone && (
                      <button
                        type="button"
                        onClick={() => void promptInstall()}
                        className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-emerald-700 transition hover:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                      >
                        <span>Install Budget Tracker App</span>
                        <span className="text-xs font-semibold">Install</span>
                      </button>
                    )}
                    {isIOS && !isStandalone && (
                      <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        iPhone tip: Tap Safari <strong>Share</strong> &rarr;{" "}
                        <strong>Add to Home Screen</strong> to save an app icon.
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-red-500/10 dark:hover:bg-red-500/15"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <ProfileAvatar user={userProfile} size={34} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {userProfile?.displayName || "Google Account"}
                          </span>
                          {userProfile?.emailAddress && (
                            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                              {userProfile.emailAddress}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-red-600 dark:text-red-400">
                        Sign out
                      </span>
                    </button>
                  </section>
                )}
              </div>

              {/* Right sticky sidebar: Month controls + Salary / Expenses / Balance */}
              <aside
                className={`order-1 space-y-4 lg:sticky lg:top-18 lg:order-2 lg:self-start ${
                  effectiveMobileTab === "summary"
                    ? "block"
                    : "hidden md:block"
                }`}
              >
              <section
                aria-label="Month Selection"
                className="glass-surface space-y-3 rounded-2xl p-4"
              >
                <div>
                  <label
                    htmlFor="month-select"
                    className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Active Month
                  </label>
                  <select
                    id="month-select"
                    value={activeMonthKey}
                    onChange={(e) => {
                      setSelectedMonth(e.target.value);
                      setMonthError(null);
                    }}
                    className="glass-input w-full rounded-xl px-3 py-2 text-sm font-medium"
                  >
                    {monthKeys.map((monthKey) => (
                      <option key={monthKey} value={monthKey}>
                        {formatMonthLabel(monthKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <form
                  onSubmit={handleAddMonth}
                  className="border-t border-slate-200/70 pt-3 dark:border-white/10"
                >
                  <label
                    htmlFor="add-month-input"
                    className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    New Month
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="add-month-input"
                      type="month"
                      value={newMonthInput}
                      onChange={(e) => {
                        setNewMonthInput(e.target.value);
                        setMonthError(null);
                      }}
                      className="glass-input min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-sm"
                    />
                    <button
                      type="submit"
                      className="glass-button shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 transition dark:text-slate-100"
                    >
                      Add month
                    </button>
                  </div>
                  {monthError && (
                    <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                      {monthError}
                    </p>
                  )}
                </form>

                {/* Track Rapido Earnings toggle switch */}
                <SidebarToggle
                  id="rapido-toggle-switch"
                  label="Track Rapido Earnings"
                  hint={
                    showRapido
                      ? "ON · Shown below Expenses"
                      : "OFF · Hidden (data preserved)"
                  }
                  checked={showRapido}
                  accent="yellow"
                  onToggle={() =>
                    setRapidoToggleByMonth((prev) => ({
                      ...prev,
                      [activeMonthKey]: !showRapido,
                    }))
                  }
                />

                {/* Leave of This Month toggle switch (starts OFF until clicked) */}
                <SidebarToggle
                  id="leave-toggle-switch"
                  label="Leave of This Month"
                  hint={
                    showLeaves
                      ? "ON · Shown below"
                      : activeMonthBudget.leaves.length > 0
                        ? `OFF · ${activeMonthBudget.leaves.length} saved (click to show)`
                        : "OFF · Hidden"
                  }
                  checked={showLeaves}
                  accent="red"
                  onToggle={() =>
                    setLeaveToggleByMonth((prev) => ({
                      ...prev,
                      [activeMonthKey]: !showLeaves,
                    }))
                  }
                />
              </section>

              <SummaryCard
                key={`summary-${activeMonthKey}`}
                salary={activeMonthBudget.salary}
                extra={activeMonthBudget.extra}
                expenses={activeMonthBudget.expenses}
                rapidoEarnings={activeMonthBudget.rapidoEarnings}
                showRapido={showRapido}
                onSalaryChange={(salary) => updateActiveMonthCash({ salary })}
                onExtraChange={(extra) => updateActiveMonthCash({ extra })}
              />
            </aside>
          </div>
          </>
        )}
      </main>

      {token && !isLoading && monthKeys.length > 0 && (
        <MobileBottomNav
          activeTab={effectiveMobileTab}
          showRapido={showRapido}
          showLeaves={showLeaves}
          onSelectTab={setMobileTab}
        />
      )}
    </div>
  );
}
