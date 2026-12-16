"use client";

import { useState } from "react";
import {
  Expense,
  getEmiRemainingAmount,
  getMonthTotals,
  RapidoEarning,
} from "@/lib/budget";

interface SummaryCardProps {
  salary: number;
  extra: number;
  expenses: Expense[];
  rapidoEarnings: RapidoEarning[];
  showRapido: boolean;
  onSalaryChange: (salary: number) => void;
  onExtraChange: (extra: number) => void;
}

function parseCashInput(
  raw: string,
  fieldLabel: string
): { value: number | null; error: string | null } {
  if (raw.trim() === "") {
    return { value: 0, error: null };
  }

  const next = Number(raw);
  if (!Number.isFinite(next)) {
    return { value: null, error: "Enter a valid number." };
  }

  if (next < 0) {
    return { value: next, error: `${fieldLabel} cannot be negative.` };
  }

  return { value: next, error: null };
}

/**
 * Minimal stacked summary card for the right sidebar:
 * Salary + Extra cash inputs, Paid Expenses, separate Pending Expenses,
 * optional Rapido Earned, and combined Balance (red when negative).
 */
export function SummaryCard({
  salary,
  extra,
  expenses,
  rapidoEarnings,
  showRapido,
  onSalaryChange,
  onExtraChange,
}: SummaryCardProps) {
  const [draftSalary, setDraftSalary] = useState<string | null>(null);
  const [salaryError, setSalaryError] = useState<string | null>(null);

  const [draftExtra, setDraftExtra] = useState<string | null>(null);
  const [extraError, setExtraError] = useState<string | null>(null);

  const [isEditingCash, setIsEditingCash] = useState(
    () => !(salary > 0 || extra > 0)
  );

  const {
    safeSalary,
    safeExtra,
    totalCash,
    paidExpenses,
    pendingExpenses,
    paidCount,
    pendingCount,
    totalExpenses,
    totalRapidoEarned,
    balance,
  } = getMonthTotals(salary, extra, expenses, rapidoEarnings, showRapido);

  const displaySalary = draftSalary ?? String(safeSalary);
  const displayExtra = draftExtra ?? String(safeExtra);
  const emiCount = expenses.filter((item) => Boolean(item.emi)).length;
  const totalEmiRemaining = expenses.reduce(
    (sum, item) => sum + getEmiRemainingAmount(item),
    0
  );

  function handleCashChange(
    raw: string,
    fieldLabel: string,
    setDraft: (value: string | null) => void,
    setError: (error: string | null) => void,
    onCommit: (value: number) => void
  ) {
    setDraft(raw);
    const parsed = parseCashInput(raw, fieldLabel);
    setError(parsed.error);
    if (parsed.value !== null) {
      onCommit(parsed.value);
    }
  }

  const isNegativeSalary = safeSalary < 0;
  const isNegativeExtra = safeExtra < 0;

  const cashParts = ["Salary"];
  if (safeExtra > 0) cashParts.push("Extra");
  if (showRapido) cashParts.push("Rapido");

  return (
    <section
      aria-label="Monthly Summary"
      className="glass-surface divide-y divide-slate-200/60 overflow-hidden rounded-2xl dark:divide-white/10"
    >
      {/* This Month Cash: Salary + Extra */}
      <div className="space-y-2.5 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            This Month Cash
          </span>
          <div className="flex items-center gap-2">
            {isEditingCash ? (
              <button
                type="button"
                disabled={Boolean(salaryError || extraError)}
                onClick={() => {
                  setDraftSalary(null);
                  setDraftExtra(null);
                  setIsEditingCash(false);
                }}
                className="glass-button rounded-md px-2 py-0.5 text-[11px] font-medium text-emerald-700 transition disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-300"
              >
                Done
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingCash(true)}
                className="glass-button rounded-md px-2 py-0.5 text-[11px] font-medium text-blue-600 transition dark:text-blue-400"
              >
                Edit
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="salary-input"
              className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Salary
            </label>
            <input
              id="salary-input"
              type="number"
              min={0}
              step="0.01"
              value={displaySalary}
              onChange={(e) =>
                handleCashChange(
                  e.target.value,
                  "Salary",
                  setDraftSalary,
                  setSalaryError,
                  onSalaryChange
                )
              }
              onBlur={() => setDraftSalary(null)}
              disabled={!isEditingCash}
              aria-invalid={Boolean(salaryError || isNegativeSalary)}
              className={`glass-input mt-1 w-full rounded-xl px-3 py-1.5 text-base font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-70 sm:text-lg ${
                salaryError || isNegativeSalary ? "glass-input-error" : ""
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="extra-input"
              className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Extra
            </label>
            <input
              id="extra-input"
              type="number"
              min={0}
              step="0.01"
              placeholder="0"
              value={displayExtra}
              onChange={(e) =>
                handleCashChange(
                  e.target.value,
                  "Extra",
                  setDraftExtra,
                  setExtraError,
                  onExtraChange
                )
              }
              onBlur={() => setDraftExtra(null)}
              disabled={!isEditingCash}
              aria-invalid={Boolean(extraError || isNegativeExtra)}
              className={`glass-input mt-1 w-full rounded-xl px-3 py-1.5 text-base font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-70 sm:text-lg ${
                extraError || isNegativeExtra ? "glass-input-error" : ""
              }`}
            />
          </div>
        </div>

        {(salaryError || isNegativeSalary) && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">
            {salaryError ?? "Salary cannot be negative."}
          </p>
        )}
        {(extraError || isNegativeExtra) && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">
            {extraError ?? "Extra amount cannot be negative."}
          </p>
        )}
      </div>

      {/* Total Earned (Salary + Rapido + Extra) */}
      <div className="bg-emerald-500/[0.04] p-4 dark:bg-emerald-400/[0.04]">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Total Earned
        </p>
        <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
          {totalCash.toFixed(2)}
        </p>
        <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {`Salary (${safeSalary.toFixed(2)})`}
          {showRapido ? ` + Rapido (${totalRapidoEarned.toFixed(2)})` : ""}
          {` + Extra (${safeExtra.toFixed(2)})`}
        </p>
      </div>

      {/* Paid Expenses (deducted from Balance) */}
      <div className="p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Paid Expenses
        </p>
        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {paidExpenses.toFixed(2)}
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {paidCount} {paidCount === 1 ? "item" : "items"} paid
          {emiCount > 0
            ? ` · EMI remaining: ${totalEmiRemaining.toFixed(2)}`
            : ""}
        </p>
      </div>

      {/* Pending Expenses (shown separately, not deducted until marked Paid) */}
      <div
        className={`p-4 ${
          pendingExpenses > 0
            ? "bg-amber-500/[0.06] dark:bg-amber-400/[0.05]"
            : ""
        }`}
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Pending
        </p>
        <p
          className={`mt-1 text-xl font-semibold tabular-nums ${
            pendingExpenses > 0
              ? "text-amber-700 dark:text-amber-300"
              : "text-slate-700 dark:text-slate-300"
          }`}
        >
          {pendingExpenses.toFixed(2)}
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {pendingCount} {pendingCount === 1 ? "item" : "items"} · Not deducted
          from balance
          {paidExpenses > 0 && pendingExpenses > 0
            ? ` · Total planned: ${totalExpenses.toFixed(2)}`
            : ""}
        </p>
      </div>

      {showRapido && (
        /* Rapido Earned (included directly in Balance when toggle is ON) */
        <div className="bg-amber-400/[0.06] p-4 dark:bg-amber-400/[0.05]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Rapido Earned
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-amber-600 dark:text-yellow-400">
            {totalRapidoEarned.toFixed(2)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {rapidoEarnings.length}{" "}
            {rapidoEarnings.length === 1 ? "entry" : "entries"} · Added to
            balance
          </p>
        </div>
      )}

      {/* Balance */}
      <div
        className={`p-4 ${
          balance < 0
            ? "bg-red-500/10 dark:bg-red-500/12"
            : "bg-emerald-500/[0.06] dark:bg-emerald-400/[0.06]"
        }`}
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Balance
        </p>
        <p
          className={`mt-1 text-2xl font-bold tabular-nums ${
            balance < 0
              ? "text-red-600 dark:text-red-400"
              : "text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {balance.toFixed(2)}
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {balance < 0
            ? "Over budget for this month"
            : `${cashParts.join(" + ")} minus paid expenses`}
        </p>
      </div>
    </section>
  );
}
