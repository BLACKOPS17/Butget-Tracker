"use client";

import { Fragment, useState } from "react";
import {
  DEFAULT_EXPENSE_STATUSES,
  Expense,
  formatShortDateLabel,
  getEmiRemainingAmount,
  validateExpense,
} from "@/lib/budget";

interface ExpenseTableProps {
  expenses: Expense[];
  defaultDate: string;
  onAddExpense: (expense: Omit<Expense, "id">) => void;
  onUpdateExpense: (id: string, updated: Partial<Expense>) => void;
  onDeleteExpense: (id: string) => void;
}

interface ExpenseDraft {
  name: string;
  amount: string;
  date: string;
  status: string;
  notes: string;
  hasEmi: boolean;
  monthsPaid: string;
  totalMonths: string;
}

function createEmptyDraft(defaultDate: string): ExpenseDraft {
  return {
    name: "",
    amount: "",
    date: defaultDate,
    status: "Pending",
    notes: "",
    hasEmi: false,
    monthsPaid: "0",
    totalMonths: "6",
  };
}

function expenseToDraft(expense: Expense): ExpenseDraft {
  return {
    name: expense.name,
    amount: String(expense.amount),
    date: expense.date ?? "",
    status: expense.status,
    notes: expense.notes,
    hasEmi: Boolean(expense.emi),
    monthsPaid: expense.emi ? String(expense.emi.monthsPaid) : "0",
    totalMonths: expense.emi ? String(expense.emi.totalMonths) : "6",
  };
}

function getStatusOptions(currentStatus: string): readonly string[] {
  return DEFAULT_EXPENSE_STATUSES.includes(
    currentStatus as (typeof DEFAULT_EXPENSE_STATUSES)[number]
  )
    ? DEFAULT_EXPENSE_STATUSES
    : [currentStatus, ...DEFAULT_EXPENSE_STATUSES];
}

/**
 * Shared validation for both Add Expense and Update Row forms.
 */
function parseAndValidateDraft(
  draft: ExpenseDraft
): { value: Omit<Expense, "id">; error: null } | { value: null; error: string } {
  const trimmedName = draft.name.trim();
  if (trimmedName === "") {
    return {
      value: null,
      error: "Please enter what this expense is for (name cannot be empty).",
    };
  }

  const parsedAmount = draft.amount.trim() === "" ? 0 : Number(draft.amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
    return {
      value: null,
      error: "Amount must be 0 or greater (no negative amounts).",
    };
  }

  const trimmedDate = draft.date.trim();
  const parsedExpense: Omit<Expense, "id"> = {
    name: trimmedName,
    amount: parsedAmount,
    status: draft.status,
    notes: draft.notes.trim(),
    date: trimmedDate !== "" ? trimmedDate : undefined,
    emi: undefined,
  };

  if (draft.hasEmi) {
    const parsedTotal = Number(draft.totalMonths);
    const parsedPaid = Number(draft.monthsPaid);

    if (!Number.isInteger(parsedTotal) || parsedTotal < 1) {
      return {
        value: null,
        error: "EMI total months must be a whole number of at least 1.",
      };
    }

    if (
      !Number.isInteger(parsedPaid) ||
      parsedPaid < 0 ||
      parsedPaid > parsedTotal
    ) {
      return {
        value: null,
        error:
          "EMI months paid must be a whole number between 0 and total months.",
      };
    }

    parsedExpense.emi = {
      totalMonths: parsedTotal,
      monthsPaid: parsedPaid,
    };
  }

  return { value: parsedExpense, error: null };
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.trim().toLowerCase();
  const tone =
    normalized === "paid"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
      : normalized === "pending"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
        : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}
    >
      {status}
    </span>
  );
}

function EmiProgressView({
  expense,
  onIncrement,
}: {
  expense: Expense;
  onIncrement: () => void;
}) {
  if (!expense.emi) {
    return <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>;
  }

  const remainingAmount = getEmiRemainingAmount(expense);
  const progressPct = Math.min(
    100,
    Math.round((expense.emi.monthsPaid / expense.emi.totalMonths) * 100)
  );
  const isComplete = expense.emi.monthsPaid >= expense.emi.totalMonths;

  return (
    <div className="min-w-[165px] space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200">
        <span>
          {expense.emi.monthsPaid} / {expense.emi.totalMonths} paid
        </span>
        <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
          Rem: {remainingAmount.toFixed(2)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        {!isComplete && (
          <button
            type="button"
            onClick={onIncrement}
            className="rounded border border-zinc-300 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            title="Record one more EMI installment paid"
          >
            +1
          </button>
        )}
      </div>
    </div>
  );
}

function EmiDraftInputs({
  draft,
  onChange,
}: {
  draft: ExpenseDraft;
  onChange: (patch: Partial<ExpenseDraft>) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
        <input
          type="checkbox"
          checked={draft.hasEmi}
          onChange={(e) => onChange({ hasEmi: e.target.checked })}
          className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
        />
        Track EMI (optional)
      </label>

      {draft.hasEmi && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <input
            type="number"
            aria-label="EMI months paid"
            min={0}
            value={draft.monthsPaid}
            onChange={(e) => onChange({ monthsPaid: e.target.value })}
            className="w-14 rounded border border-zinc-300 bg-white px-2 py-1 text-center text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <span className="text-zinc-400">/</span>
          <input
            type="number"
            aria-label="EMI total months"
            min={1}
            value={draft.totalMonths}
            onChange={(e) => onChange({ totalMonths: e.target.value })}
            className="w-14 rounded border border-zinc-300 bg-white px-2 py-1 text-center text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <span className="text-zinc-500 dark:text-zinc-400">months</span>
        </div>
      )}
    </div>
  );
}

/**
 * Expense table supporting adding rows with an optional date, per-row
 * Edit/Update/Cancel workflow, deleting rows, EMI tracking, and mobile cards.
 */
export function ExpenseTable({
  expenses,
  defaultDate,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}: ExpenseTableProps) {
  const [addDraft, setAddDraft] = useState<ExpenseDraft>(() =>
    createEmptyDraft(defaultDate)
  );
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ExpenseDraft>(() =>
    createEmptyDraft(defaultDate)
  );
  const [editError, setEditError] = useState<string | null>(null);

  function updateAddDraft(patch: Partial<ExpenseDraft>) {
    setAddDraft((prev) => ({ ...prev, ...patch }));
    if (addError) setAddError(null);
  }

  function updateEditDraft(patch: Partial<ExpenseDraft>) {
    setEditDraft((prev) => ({ ...prev, ...patch }));
    if (editError) setEditError(null);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const result = parseAndValidateDraft(addDraft);
    if (result.error !== null) {
      setAddError(result.error);
      return;
    }

    setAddError(null);
    onAddExpense(result.value);
    setAddDraft(createEmptyDraft(addDraft.date || defaultDate));
  }

  function startEditing(expense: Expense) {
    setEditingId(expense.id);
    setEditDraft(expenseToDraft(expense));
    setEditError(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditError(null);
  }

  function saveEdit(id: string) {
    const result = parseAndValidateDraft(editDraft);
    if (result.error !== null) {
      setEditError(result.error);
      return;
    }

    onUpdateExpense(id, result.value);
    setEditingId(null);
    setEditError(null);
  }

  function handleDelete(id: string) {
    if (editingId === id) {
      cancelEditing();
    }
    onDeleteExpense(id);
  }

  function handleIncrementEmi(expense: Expense) {
    if (!expense.emi) return;
    if (expense.emi.monthsPaid >= expense.emi.totalMonths) return;
    onUpdateExpense(expense.id, {
      emi: {
        ...expense.emi,
        monthsPaid: expense.emi.monthsPaid + 1,
      },
    });
  }

  function handleEditKeyDown(e: React.KeyboardEvent, id: string) {
    if (e.key === "Enter") {
      e.preventDefault();
      saveEdit(id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEditing();
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Expenses
        </h2>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          {expenses.length} {expenses.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      {/* Add new expense row form */}
      <form
        onSubmit={handleAdd}
        noValidate
        className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-12">
          <div className="md:col-span-3">
            <label
              htmlFor="new-expense-name"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              For <span className="text-red-500">*</span>
            </label>
            <input
              id="new-expense-name"
              type="text"
              placeholder="e.g. Rent, Laptop EMI"
              value={addDraft.name}
              onChange={(e) => updateAddDraft({ name: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="new-expense-amount"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Amount
            </label>
            <input
              id="new-expense-amount"
              type="number"
              min={0}
              step="0.01"
              placeholder="0.00"
              value={addDraft.amount}
              onChange={(e) => updateAddDraft({ amount: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="new-expense-date"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Date
            </label>
            <input
              id="new-expense-date"
              type="date"
              value={addDraft.date}
              onChange={(e) => updateAddDraft({ date: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="new-expense-status"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Status
            </label>
            <select
              id="new-expense-status"
              value={addDraft.status}
              onChange={(e) => updateAddDraft({ status: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {DEFAULT_EXPENSE_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 md:col-span-3">
            <label
              htmlFor="new-expense-notes"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Notes
            </label>
            <input
              id="new-expense-notes"
              type="text"
              placeholder="Optional notes"
              value={addDraft.notes}
              onChange={(e) => updateAddDraft({ notes: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
          <EmiDraftInputs draft={addDraft} onChange={updateAddDraft} />

          <button
            type="submit"
            className="ml-auto rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
          >
            Add Expense
          </button>
        </div>

        {addError && (
          <p
            role="alert"
            className="text-xs font-medium text-red-600 dark:text-red-400"
          >
            {addError}
          </p>
        )}
      </form>

      {expenses.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No expenses added for this month yet. Use the form above to add your
          first row.
        </p>
      ) : (
        <>
          {/* Mobile card layout (< md) */}
          <div className="space-y-3 md:hidden">
            {expenses.map((expense) => {
              const isEditing = editingId === expense.id;
              const rowErrors = validateExpense(expense);

              if (isEditing) {
                return (
                  <article
                    key={expense.id}
                    className="space-y-3 rounded-lg border-2 border-blue-500 bg-blue-50/30 p-3.5 dark:bg-blue-950/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                        Editing ID #{expense.id}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(expense.id)}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          For
                        </label>
                        <input
                          type="text"
                          value={editDraft.name}
                          onChange={(e) =>
                            updateEditDraft({ name: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                          className="w-full rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                            Amount
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={editDraft.amount}
                            onChange={(e) =>
                              updateEditDraft({ amount: e.target.value })
                            }
                            onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                            className="w-full rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                            Status
                          </label>
                          <select
                            value={editDraft.status}
                            onChange={(e) =>
                              updateEditDraft({ status: e.target.value })
                            }
                            className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                          >
                            {getStatusOptions(editDraft.status).map(
                              (option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Date
                        </label>
                        <input
                          type="date"
                          value={editDraft.date}
                          onChange={(e) =>
                            updateEditDraft({ date: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                          className="w-full rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Notes
                        </label>
                        <input
                          type="text"
                          value={editDraft.notes}
                          onChange={(e) =>
                            updateEditDraft({ notes: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                          className="w-full rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>
                    </div>

                    <EmiDraftInputs
                      draft={editDraft}
                      onChange={updateEditDraft}
                    />

                    {editError && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-red-600 dark:text-red-400"
                      >
                        {editError}
                      </p>
                    )}
                  </article>
                );
              }

              return (
                <article
                  key={expense.id}
                  className={`space-y-2.5 rounded-lg border p-3.5 ${
                    rowErrors.length > 0
                      ? "border-red-300 bg-red-50/40 dark:border-red-900/70 dark:bg-red-950/20"
                      : "border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                          #{expense.id}
                        </span>
                        {expense.date && (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            · {formatShortDateLabel(expense.date)}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        {expense.name || (
                          <span className="text-red-600">(Missing name)</span>
                        )}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditing(expense)}
                        className="rounded px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(expense.id)}
                        className="rounded px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {expense.amount.toFixed(2)}
                    </span>
                    <StatusBadge status={expense.status} />
                  </div>

                  {expense.emi && (
                    <EmiProgressView
                      expense={expense}
                      onIncrement={() => handleIncrementEmi(expense)}
                    />
                  )}

                  {expense.notes && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {expense.notes}
                    </p>
                  )}

                  {rowErrors.length > 0 && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      {rowErrors.join(" ")}
                    </p>
                  )}
                </article>
              );
            })}
          </div>

          {/* Desktop table layout (>= md) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="px-2 py-2.5">ID</th>
                  <th className="px-2 py-2.5">For</th>
                  <th className="px-2 py-2.5">Amount</th>
                  <th className="px-2 py-2.5">Status</th>
                  <th className="px-2 py-2.5">Date</th>
                  <th className="px-2 py-2.5">EMI Progress</th>
                  <th className="px-2 py-2.5">Notes</th>
                  <th className="px-2 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {expenses.map((expense) => {
                  const isEditing = editingId === expense.id;
                  const rowErrors = validateExpense(expense);

                  if (isEditing) {
                    return (
                      <Fragment key={expense.id}>
                        <tr className="bg-blue-50/40 dark:bg-blue-950/20">
                          <td className="px-2 py-3 align-top font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                            {expense.id}
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="text"
                              aria-label="Expense name"
                              value={editDraft.name}
                              onChange={(e) =>
                                updateEditDraft({ name: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                              className="w-full min-w-[120px] rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="number"
                              aria-label="Expense amount"
                              min={0}
                              step="0.01"
                              value={editDraft.amount}
                              onChange={(e) =>
                                updateEditDraft({ amount: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                              className="w-24 rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <select
                              aria-label="Expense status"
                              value={editDraft.status}
                              onChange={(e) =>
                                updateEditDraft({ status: e.target.value })
                              }
                              className="rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              {getStatusOptions(editDraft.status).map(
                                (option) => (
                                  <option key={option} value={option}>
                                    {option}
                                  </option>
                                )
                              )}
                            </select>
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="date"
                              aria-label="Expense date"
                              value={editDraft.date}
                              onChange={(e) =>
                                updateEditDraft({ date: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                              className="rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <EmiDraftInputs
                              draft={editDraft}
                              onChange={updateEditDraft}
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="text"
                              aria-label="Expense notes"
                              value={editDraft.notes}
                              onChange={(e) =>
                                updateEditDraft({ notes: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                              className="w-full min-w-[120px] rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEdit(expense.id)}
                                className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-emerald-700"
                              >
                                Update
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditing}
                                className="rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                        {editError && (
                          <tr className="bg-blue-50/40 dark:bg-blue-950/20">
                            <td colSpan={8} className="px-2 pb-3 pt-0">
                              <p
                                role="alert"
                                className="text-xs font-medium text-red-600 dark:text-red-400"
                              >
                                {editError}
                              </p>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  }

                  return (
                    <tr
                      key={expense.id}
                      className={
                        rowErrors.length > 0
                          ? "bg-red-50/40 dark:bg-red-950/20"
                          : "hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                      }
                    >
                      <td className="px-2 py-3 align-middle font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {expense.id}
                      </td>
                      <td className="px-2 py-3 align-middle font-medium text-zinc-900 dark:text-zinc-100">
                        {expense.name || (
                          <span className="text-xs font-medium text-red-600 dark:text-red-400">
                            (Missing name)
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 align-middle font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                        <span
                          className={
                            expense.amount < 0
                              ? "text-red-600 dark:text-red-400"
                              : ""
                          }
                        >
                          {expense.amount.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-2 py-3 align-middle">
                        <StatusBadge status={expense.status} />
                      </td>
                      <td className="px-2 py-3 align-middle whitespace-nowrap text-xs text-zinc-600 dark:text-zinc-400">
                        {expense.date ? (
                          <div>
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">
                              {formatShortDateLabel(expense.date)}
                            </span>
                            <span className="ml-1.5 font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                              {expense.date}
                            </span>
                          </div>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-600">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 align-middle">
                        <EmiProgressView
                          expense={expense}
                          onIncrement={() => handleIncrementEmi(expense)}
                        />
                      </td>
                      <td className="px-2 py-3 align-middle text-zinc-600 dark:text-zinc-400">
                        {expense.notes || (
                          <span className="text-zinc-400 dark:text-zinc-600">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 align-middle text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditing(expense)}
                            className="rounded px-2.5 py-1 text-xs font-medium text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(expense.id)}
                            className="rounded px-2.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
