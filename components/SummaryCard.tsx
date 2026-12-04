"use client";

import { useState } from "react";
import { Expense, getEmiRemainingAmount, RapidoEarning } from "@/lib/budget";

interface SummaryCardProps {
  salary: number;
  expenses: Expense[];
  rapidoEarnings: RapidoEarning[];
  showRapido: boolean;
  onSalaryChange: (salary: number) => void;
}

/**
 * Minimal stacked summary card for the right sidebar:
 * Salary input, Total Expenses, Balance (Salary - Expenses, red when negative),
 * and separate Rapido Earned total.
 */
export function SummaryCard({
  salary,
  expenses,
  rapidoEarnings,
  showRapido,
  onSalaryChange,
}: SummaryCardProps) {
  const [draftSalary, setDraftSalary] = useState<string | null>(null);
  const [salaryError, setSalaryError] = useState<string | null>(null);

  const safeSalary = Number.isFinite(salary) ? salary : 0;
  const displaySalary = draftSalary ?? String(safeSalary);
  const totalExpenses = expenses.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  const balance = safeSalary - totalExpenses;
  const emiCount = expenses.filter((item) => Boolean(item.emi)).length;
  const totalEmiRemaining = expenses.reduce(
    (sum, item) => sum + getEmiRemainingAmount(item),
    0
  );
  const totalRapidoEarned = rapidoEarnings.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  const totalBalance = balance + totalRapidoEarned;

  function handleSalaryInput(raw: string) {
    setDraftSalary(raw);

    if (raw.trim() === "") {
      setSalaryError(null);
      onSalaryChange(0);
      return;
    }

    const next = Number(raw);
    if (!Number.isFinite(next)) {
      setSalaryError("Enter a valid number.");
      return;
    }

    if (next < 0) {
      setSalaryError("Salary cannot be negative.");
      onSalaryChange(next);
      return;
    }

    setSalaryError(null);
    onSalaryChange(next);
  }

  const isNegativeSalary = safeSalary < 0;

  return (
    <section
      aria-label="Monthly Summary"
      className="divide-y divide-zinc-200/80 rounded-xl border border-zinc-200/90 bg-white dark:divide-zinc-800/80 dark:border-zinc-800 dark:bg-zinc-900"
    >
      {/* Salary */}
      <div className="p-4">
        <label
          htmlFor="salary-input"
          className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
        >
          Salary
        </label>
        <input
          id="salary-input"
          type="number"
          min={0}
          step="0.01"
          value={displaySalary}
          onChange={(e) => handleSalaryInput(e.target.value)}
          onBlur={() => setDraftSalary(null)}
          aria-invalid={Boolean(salaryError || isNegativeSalary)}
          className={`mt-1.5 w-full rounded-lg border bg-zinc-50 px-3 py-1.5 text-lg font-semibold tabular-nums text-zinc-900 focus:outline-none dark:bg-zinc-950 dark:text-zinc-100 ${
            salaryError || isNegativeSalary
              ? "border-red-500 focus:border-red-500"
              : "border-zinc-200 focus:border-blue-500 dark:border-zinc-800"
          }`}
        />
        {(salaryError || isNegativeSalary) && (
          <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
            {salaryError ?? "Salary cannot be negative."}
          </p>
        )}
      </div>

      {/* Total Expenses */}
      <div className="p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Total Expenses
        </p>
        <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
          {totalExpenses.toFixed(2)}
        </p>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          {expenses.length} {expenses.length === 1 ? "item" : "items"}
          {emiCount > 0
            ? ` · EMI remaining: ${totalEmiRemaining.toFixed(2)}`
            : ""}
        </p>
      </div>

      {/* Balance */}
      <div
        className={`p-4 ${
          balance < 0 ? "bg-red-50/40 dark:bg-red-950/15" : ""
        }`}
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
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
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          {balance < 0
            ? "Over budget for this month"
            : "Salary minus total expenses"}
        </p>
      </div>

      {showRapido && (
        <>
          {/* Rapido Earned (tracked separately from Balance) */}
          <div className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Rapido Earned
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-amber-600 dark:text-yellow-400">
              {totalRapidoEarned.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {rapidoEarnings.length}{" "}
              {rapidoEarnings.length === 1 ? "entry" : "entries"} · Tracked
              separately
            </p>
          </div>

          {/* Total Balance (Balance + Rapido Earned) */}
          <div
            className={`p-4 ${
              totalBalance < 0 ? "bg-red-50/40 dark:bg-red-950/15" : ""
            }`}
          >
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Balance
            </p>
            <p
              className={`mt-1 text-2xl font-bold tabular-nums ${
                totalBalance < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {totalBalance.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Balance + Rapido earned
            </p>
          </div>
        </>
      )}
    </section>
  );
}
