"use client";

import Script from "next/script";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExpenseTable } from "@/components/ExpenseTable";
import { LeaveTrackerCard } from "@/components/LeaveTrackerCard";
import { LoginButton } from "@/components/LoginButton";
import { MobileBottomNav, MobileTab } from "@/components/MobileBottomNav";
import { RapidoEarningsCard } from "@/components/RapidoEarningsCard";
import { SummaryCard } from "@/components/SummaryCard";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import {
  BudgetData,
  createEmptyMonthBudget,
  Expense,
  formatMonthLabel,
  getCurrentMonthKey,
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
    <div className="flex items-center justify-between gap-3 border-t border-zinc-200/80 pt-3 dark:border-zinc-800/80">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block cursor-pointer text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          {label}
        </label>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{hint}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 dark:focus:ring-offset-zinc-900 ${
          checked
            ? TOGGLE_ACCENT_CLASSES[accent]
            : "border-zinc-300 bg-zinc-200 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-800"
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [budget, setBudget] = useState<BudgetData>({ months: {} });
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [todayDateKey, setTodayDateKey] = useState<string>("");
  const [newMonthInput, setNewMonthInput] = useState<string>("");
  const [mobileTab, setMobileTab] = useState<MobileTab>("expenses");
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

  const monthKeys = useMemo(
    () => sortMonthKeysDesc(Object.keys(budget.months)),
    [budget.months]
  );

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

  const activeExpensesTotal = activeMonthBudget.expenses.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  const activeBalance =
    (Number.isFinite(activeMonthBudget.salary) ? activeMonthBudget.salary : 0) -
    activeExpensesTotal;
  const activeRapidoTotal = activeMonthBudget.rapidoEarnings.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  const activeTotalBalance = activeBalance + activeRapidoTotal;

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
        const result = await loadData(accessToken);
        if (!cancelled) {
          applyDriveLoadResult(result);
        }
      } catch (err) {
        if (!cancelled) {
          handleDriveFailure(err, "Failed to load budget.json.");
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
      const result = await loadData(token);
      applyDriveLoadResult(result);
    } catch (err) {
      handleDriveFailure(err, "Failed to load budget.json.");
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

  function handleSalaryChange(salary: number) {
    if (!activeMonthKey) return;
    setBudget((prev) => {
      const current = prev.months[activeMonthKey] ?? createEmptyMonthBudget();
      return {
        ...prev,
        months: {
          ...prev.months,
          [activeMonthKey]: { ...current, salary },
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

  async function handleSave() {
    if (!token) return;

    if (validationErrors.length > 0) {
      setDriveError(
        `Please fix validation errors before saving: ${validationErrors[0]}`
      );
      return;
    }

    setIsSaving(true);
    setDriveError(null);
    setStatusMessage(null);

    try {
      const result = await saveData(token, budget, driveFileId);
      setDriveFileId(result.fileId);
      setHasUnsavedChanges(false);
      setStatusMessage("Saved to Google Drive (budget.json).");
    } catch (err) {
      handleDriveFailure(err, "Failed to save budget.json.");
    } finally {
      setIsSaving(false);
    }
  }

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
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={initGoogle}
        onError={handleScriptError}
      />

      {/* Sticky minimal top bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">
              Budget Tracker
            </h1>
            {token && !isLoading && monthKeys.length > 0 && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  hasUnsavedChanges
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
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
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />

          {/* Compact Mobile Header Action (< md) */}
          <div className="flex shrink-0 items-center gap-2 md:hidden">
            {token ? (
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || isLoading || monthKeys.length === 0}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving && (
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                {isSaving ? "Saving..." : "Save"}
              </button>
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
            {canInstall && !isStandalone && (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  {isLoading ? "Loading..." : "Reload"}
                </button>
                <button
                  type="button"
                  onClick={() => downloadBudgetJson(budget)}
                  disabled={isLoading || monthKeys.length === 0}
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => downloadBudgetCsv(budget)}
                  disabled={isLoading || monthKeys.length === 0}
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  Import JSON
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || isLoading || monthKeys.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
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
            className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-sm ${
              sessionExpired
                ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                : "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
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
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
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
          <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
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
          <section className="mx-auto mt-8 w-full max-w-lg rounded-xl border border-zinc-200/90 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-semibold">
              {sessionExpired
                ? "Your Google session expired"
                : "Sign in to manage your budget"}
            </h2>
            <p className="mx-auto mt-2 text-sm text-zinc-500 dark:text-zinc-400">
              Your data stays inside{" "}
              <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:bg-zinc-800">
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
                  className="rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Install App
                </button>
              )}
            </div>
          </section>
        ) : isLoading ? (
          <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200/90 bg-white p-10 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            <span>Loading budget.json from your Google Drive...</span>
          </section>
        ) : monthKeys.length === 0 ? (
          <section className="rounded-xl border border-zinc-200/90 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            Could not load budget months. Click Reload above to try again.
          </section>
        ) : (
          <>
            {/* Mobile Quick Balance Strip (< md) */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/90 bg-white px-3.5 py-2.5 text-xs md:hidden dark:border-zinc-800 dark:bg-zinc-900">
              <span className="font-medium text-zinc-500 dark:text-zinc-400">
                {formatMonthLabel(activeMonthKey)}
              </span>
              <span
                className={`font-bold tabular-nums ${
                  (showRapido ? activeTotalBalance : activeBalance) < 0
                    ? "text-red-600 dark:text-red-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {showRapido
                  ? `Total: ${activeTotalBalance.toFixed(2)}`
                  : `Balance: ${activeBalance.toFixed(2)}`}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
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
                  <section className="divide-y divide-zinc-200/80 rounded-xl border border-zinc-200/90 bg-white dark:divide-zinc-800/80 dark:border-zinc-800 dark:bg-zinc-900 md:hidden">
                    <div className="p-4">
                      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Drive &amp; Backup Tools
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        Manage your Google Drive budget.json and backups
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void reloadFromDrive(true)}
                      disabled={isLoading || isSaving}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-zinc-800/50"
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
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-zinc-800/50"
                    >
                      <span>Export backup (.json)</span>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        Export JSON
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadBudgetCsv(budget)}
                      disabled={isLoading || monthKeys.length === 0}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-zinc-800/50"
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
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-zinc-800/50"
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
                        className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30"
                      >
                        <span>Install Budget Tracker App</span>
                        <span className="text-xs font-semibold">Install</span>
                      </button>
                    )}
                    {isIOS && !isStandalone && (
                      <div className="px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                        iPhone tip: Tap Safari <strong>Share</strong> &rarr;{" "}
                        <strong>Add to Home Screen</strong> to save an app icon.
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      <span>Google Account</span>
                      <span>Sign out</span>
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
                className="space-y-3 rounded-xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <label
                    htmlFor="month-select"
                    className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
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
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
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
                  className="border-t border-zinc-200/80 pt-3 dark:border-zinc-800/80"
                >
                  <label
                    htmlFor="add-month-input"
                    className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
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
                      className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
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
                expenses={activeMonthBudget.expenses}
                rapidoEarnings={activeMonthBudget.rapidoEarnings}
                showRapido={showRapido}
                onSalaryChange={handleSalaryChange}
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
