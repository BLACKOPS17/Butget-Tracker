"use client";

import { Fragment, useMemo, useState } from "react";
import { BankStatementModal } from "@/components/BankStatementModal";
import {
  DEFAULT_EXPENSE_STATUSES,
  Expense,
  formatShortDateLabel,
  getEmiRemainingAmount,
  validateExpense,
} from "@/lib/budget";
import { parsePastedSheetExpenses } from "@/lib/exportImport";

const DEC_SHEET_SAMPLE = [
  "ID\tFOR\tAMOUNT\tSTATUS\tNOTES\tDate",
  "1\tSnacks (Home)\t65\tCompleted\t\t12/1/2026",
  "2\tMaggie\t30\tCompleted\t\t12/1/2026",
  "3\tFor Home\t3000\tCompleted\t\t12/1/2026",
  "4\tEMI Lap\t6875\tCompleted\t\t12/1/2026",
  "5\tfor Gold Loan\t5450\tCompleted\t\t12/1/2026",
  "5\tChicken (Home)\t250\tCompleted\t\t12/1/2026",
  "6\ttea & snacks\t35\tCompleted\t\t12/2/2026",
  "7\tLunch\t120\tCompleted\t\t12/2/2026",
  "8\ttea & snacks with team\t90\tCompleted\t\t12/2/2026",
  "9\tPetrol\t540\tCompleted\t\t12/2/2026",
  "10\tElani (Rapido)\t30\tCompleted\t\t12/3/2026",
  "11\tSnacks\t40\tCompleted\t\t12/3/2026",
  "12\tOnion For ( Home )\t30\tCompleted\t\t12/3/2026",
  "13\tSnacks\t20\tCompleted\t\t12/4/2026",
  "14\tChicken (Home)\t200\tCompleted\t\t12/4/2026",
].join("\n");

interface ExpenseTableProps {
  expenses: Expense[];
  defaultDate: string;
  onAddExpense: (expense: Omit<Expense, "id">) => void;
  onAddExpensesBulk: (expenses: Omit<Expense, "id">[]) => void;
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

type ExpenseCategory = "petrol" | "home" | "rapido" | null;
type ExpenseCategoryFilter =
  | "all"
  | "petrol"
  | "home"
  | "rapido"
  | "emi"
  | "other";

function isEmiExpense(expense: Expense): boolean {
  return Boolean(expense.emi) || expense.name.toLowerCase().includes("emi");
}

function getExpenseCategory(name: string): ExpenseCategory {
  const lower = name.toLowerCase();
  if (lower.includes("petrol")) return "petrol";
  if (lower.includes("home")) return "home";
  if (lower.includes("rapido")) return "rapido";
  return null;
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
  const trimmedAmount = draft.amount.trim();

  if (trimmedName === "" && trimmedAmount === "") {
    return {
      value: null,
      error: "Please fill in both 'For' and 'Amount' before continuing.",
    };
  }

  if (trimmedName === "") {
    return {
      value: null,
      error: "Please enter what this expense is for ('For' cannot be empty).",
    };
  }

  if (trimmedAmount === "") {
    return {
      value: null,
      error: "Please enter an amount ('Amount' cannot be empty).",
    };
  }

  const parsedAmount = Number(trimmedAmount);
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
      ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-400/25"
      : normalized === "pending"
        ? "bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/25 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-400/25"
        : "bg-slate-500/15 text-slate-700 ring-1 ring-slate-500/20 dark:bg-white/10 dark:text-slate-300 dark:ring-white/15";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium backdrop-blur-sm ${tone}`}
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
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/12">
          <div
            className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-400"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        {!isComplete && (
          <button
            type="button"
            onClick={onIncrement}
            className="glass-button rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-700 transition dark:text-slate-200"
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
            className="glass-input w-14 rounded-lg px-2 py-1 text-center"
          />
          <span className="text-slate-400">/</span>
          <input
            type="number"
            aria-label="EMI total months"
            min={1}
            value={draft.totalMonths}
            onChange={(e) => onChange({ totalMonths: e.target.value })}
            className="glass-input w-14 rounded-lg px-2 py-1 text-center"
          />
          <span className="text-slate-500 dark:text-slate-400">months</span>
        </div>
      )}
    </div>
  );
}

/**
 * Shared Add Expense form used by both the desktop inline panel and mobile modal.
 */
function AddExpenseForm({
  idPrefix,
  draft,
  error,
  onChange,
  onSubmit,
  onCancel,
  className,
}: {
  idPrefix: string;
  draft: ExpenseDraft;
  error: string | null;
  onChange: (patch: Partial<ExpenseDraft>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel?: () => void;
  className?: string;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className={className}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-12">
        <div className="md:col-span-3">
          <label
            htmlFor={`${idPrefix}-name`}
            className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            For <span className="text-red-500">*</span>
          </label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            placeholder="e.g. Rent, Laptop EMI"
            value={draft.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor={`${idPrefix}-amount`}
            className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Amount <span className="text-red-500">*</span>
          </label>
          <input
            id={`${idPrefix}-amount`}
            type="number"
            min={0}
            step="0.01"
            placeholder="0.00"
            value={draft.amount}
            onChange={(e) => onChange({ amount: e.target.value })}
            className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor={`${idPrefix}-date`}
            className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Date
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            value={draft.date}
            onChange={(e) => onChange({ date: e.target.value })}
            className="glass-input w-full rounded-lg px-2 py-1.5 text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor={`${idPrefix}-status`}
            className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Status
          </label>
          <select
            id={`${idPrefix}-status`}
            value={draft.status}
            onChange={(e) => onChange({ status: e.target.value })}
            className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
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
            htmlFor={`${idPrefix}-notes`}
            className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Notes
          </label>
          <input
            id={`${idPrefix}-notes`}
            type="text"
            placeholder="Optional notes"
            value={draft.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
            className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-2.5 dark:border-white/10">
        <EmiDraftInputs draft={draft} onChange={onChange} />

        <div className="ml-auto flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="glass-button rounded-lg px-3.5 py-1.5 text-sm font-medium text-slate-700 transition dark:text-slate-200"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="rounded-lg bg-blue-600/90 px-4 py-1.5 text-sm font-medium text-white shadow-sm shadow-blue-600/25 backdrop-blur-sm transition hover:bg-blue-600"
          >
            Add Expense
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-xs font-medium text-red-600 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </form>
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
  onAddExpensesBulk,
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

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [showMobileAddModal, setShowMobileAddModal] = useState(false);
  const [pendingDeleteExpense, setPendingDeleteExpense] =
    useState<Expense | null>(null);
  const [validationWarning, setValidationWarning] = useState<string | null>(
    null
  );
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [categoryFilter, setCategoryFilter] =
    useState<ExpenseCategoryFilter>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const categoryStats = useMemo(() => {
    let allTotal = 0;
    let petrolCount = 0;
    let petrolTotal = 0;
    let homeCount = 0;
    let homeTotal = 0;
    let rapidoCount = 0;
    let rapidoTotal = 0;
    let emiCount = 0;
    let emiTotal = 0;
    let otherCount = 0;

    for (const item of expenses) {
      const amount = Number.isFinite(item.amount) ? item.amount : 0;
      allTotal += amount;
      const category = getExpenseCategory(item.name);
      const isEmi = isEmiExpense(item);
      if (category === "petrol") {
        petrolCount += 1;
        petrolTotal += amount;
      } else if (category === "home") {
        homeCount += 1;
        homeTotal += amount;
      } else if (category === "rapido") {
        rapidoCount += 1;
        rapidoTotal += amount;
      }
      if (isEmi) {
        emiCount += 1;
        emiTotal += amount;
      }
      if (category === null && !isEmi) {
        otherCount += 1;
      }
    }

    return {
      allCount: expenses.length,
      allTotal,
      petrolCount,
      petrolTotal,
      homeCount,
      homeTotal,
      rapidoCount,
      rapidoTotal,
      emiCount,
      emiTotal,
      otherCount,
    };
  }, [expenses]);

  const statusOptions = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const status of DEFAULT_EXPENSE_STATUSES) {
      const key = status.trim().toLowerCase();
      map.set(key, { key, label: status, count: 0 });
    }
    for (const item of expenses) {
      const label = item.status.trim() || "Unknown";
      const key = label.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { key, label, count: 1 });
      }
    }
    // Keep the active selection visible if its last matching row was removed.
    if (statusFilter !== "all" && !map.has(statusFilter)) {
      map.set(statusFilter, {
        key: statusFilter,
        label: statusFilter,
        count: 0,
      });
    }
    return Array.from(map.values());
  }, [expenses, statusFilter]);

  const activeStatusLabel =
    statusFilter === "all"
      ? null
      : (statusOptions.find((option) => option.key === statusFilter)?.label ??
        statusFilter);

  const filteredExpenses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return expenses.filter((item) => {
      if (categoryFilter === "emi") {
        if (!isEmiExpense(item)) return false;
      } else if (categoryFilter === "other") {
        if (getExpenseCategory(item.name) !== null || isEmiExpense(item)) {
          return false;
        }
      } else if (
        categoryFilter !== "all" &&
        getExpenseCategory(item.name) !== categoryFilter
      ) {
        return false;
      }
      if (
        statusFilter !== "all" &&
        (item.status.trim() || "Unknown").toLowerCase() !== statusFilter
      ) {
        return false;
      }
      if (dateFilter && (item.date ?? "") !== dateFilter) {
        return false;
      }
      if (!query) return true;
      // Only match name, notes, and amount (matching the placeholder) so status
      // letters like "d" (Paid/Pending) or date digits like "20" don't match every row.
      return (
        item.name.toLowerCase().includes(query) ||
        item.notes.toLowerCase().includes(query) ||
        String(item.amount).includes(query)
      );
    });
  }, [expenses, categoryFilter, statusFilter, dateFilter, searchQuery]);

  const filteredTotal = useMemo(
    () =>
      filteredExpenses.reduce(
        (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
        0
      ),
    [filteredExpenses]
  );

  const hasActiveFilter =
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    dateFilter !== "" ||
    searchQuery.trim() !== "";

  const parsedBulk = useMemo(
    () => parsePastedSheetExpenses(bulkText, defaultDate),
    [bulkText, defaultDate]
  );

  const bulkTotalAmount = useMemo(
    () => parsedBulk.expenses.reduce((sum, item) => sum + item.amount, 0),
    [parsedBulk.expenses]
  );

  function handleConfirmBulkAdd() {
    if (parsedBulk.expenses.length === 0) return;
    onAddExpensesBulk(parsedBulk.expenses);
    setBulkText("");
    setShowBulkModal(false);
  }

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
      setValidationWarning(result.error);
      return;
    }

    setAddError(null);
    setValidationWarning(null);
    onAddExpense(result.value);
    setAddDraft(createEmptyDraft(addDraft.date || defaultDate));
    setShowMobileAddModal(false);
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
      setValidationWarning(result.error);
      return;
    }

    onUpdateExpense(id, result.value);
    setEditingId(null);
    setEditError(null);
    setValidationWarning(null);
  }

  function handleDelete(id: string) {
    const target = expenses.find((item) => item.id === id) ?? null;
    setPendingDeleteExpense(target);
  }

  function confirmDelete() {
    if (!pendingDeleteExpense) return;
    if (editingId === pendingDeleteExpense.id) {
      cancelEditing();
    }
    onDeleteExpense(pendingDeleteExpense.id);
    setPendingDeleteExpense(null);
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
    <section className="glass-surface space-y-4 rounded-2xl p-4 sm:p-5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Expenses
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {!hasActiveFilter
                ? `${expenses.length} ${expenses.length === 1 ? "entry" : "entries"}`
                : `${filteredExpenses.length} of ${expenses.length} entries · Total: ${filteredTotal.toFixed(2)}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStatementModal(true)}
              className="glass-button rounded-lg px-3 py-1.5 text-xs font-medium text-emerald-700 transition dark:text-emerald-300"
            >
              Import Statement
            </button>
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="glass-button rounded-lg px-3 py-1.5 text-xs font-medium text-blue-600 transition dark:text-blue-400"
            >
              Bulk Add / Paste Sheet
            </button>
            <button
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="glass-button inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 transition dark:text-slate-200"
            >
              <span>{isCollapsed ? "Expand" : "Collapse"}</span>
              <svg
                className={`h-3.5 w-3.5 transition-transform ${
                  isCollapsed ? "" : "rotate-180"
                }`}
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Petrol & Home calculator + filter strip (stays visible even when collapsed) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
              categoryFilter === "all"
                ? "border-slate-400/70 bg-slate-900 text-white dark:border-slate-500 dark:bg-slate-100 dark:text-slate-900"
                : "border-slate-300/60 bg-white/40 text-slate-700 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
            }`}
          >
            All ({categoryStats.allCount}): {categoryStats.allTotal.toFixed(2)}
          </button>

          <button
            type="button"
            onClick={() =>
              setCategoryFilter((prev) => (prev === "petrol" ? "all" : "petrol"))
            }
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
              categoryFilter === "petrol"
                ? "border-orange-500 bg-orange-500 text-white shadow-sm"
                : "border-orange-400/60 bg-orange-500/15 text-orange-800 hover:bg-orange-500/25 dark:border-orange-400/50 dark:bg-orange-500/20 dark:text-orange-200 dark:hover:bg-orange-500/30"
            }`}
          >
            Petrol ({categoryStats.petrolCount}):{" "}
            {categoryStats.petrolTotal.toFixed(2)}
          </button>

          <button
            type="button"
            onClick={() =>
              setCategoryFilter((prev) => (prev === "home" ? "all" : "home"))
            }
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
              categoryFilter === "home"
                ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                : "border-blue-400/60 bg-blue-500/15 text-blue-800 hover:bg-blue-500/25 dark:border-blue-400/50 dark:bg-blue-500/20 dark:text-blue-200 dark:hover:bg-blue-500/30"
            }`}
          >
            Home ({categoryStats.homeCount}):{" "}
            {categoryStats.homeTotal.toFixed(2)}
          </button>

          <button
            type="button"
            onClick={() =>
              setCategoryFilter((prev) => (prev === "rapido" ? "all" : "rapido"))
            }
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
              categoryFilter === "rapido"
                ? "border-amber-500 bg-amber-500 text-slate-950 shadow-sm"
                : "border-amber-400/60 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30"
            }`}
          >
            Rapido ({categoryStats.rapidoCount}):{" "}
            {categoryStats.rapidoTotal.toFixed(2)}
          </button>

          {(categoryStats.emiCount > 0 || categoryFilter === "emi") && (
            <button
              type="button"
              onClick={() =>
                setCategoryFilter((prev) => (prev === "emi" ? "all" : "emi"))
              }
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                categoryFilter === "emi"
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-indigo-400/60 bg-indigo-500/15 text-indigo-800 hover:bg-indigo-500/25 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30"
              }`}
            >
              EMI ({categoryStats.emiCount}):{" "}
              {categoryStats.emiTotal.toFixed(2)}
            </button>
          )}

          {/* Filter by category, status, date & search expenses */}
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <select
              aria-label="Filter expenses by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as ExpenseCategoryFilter)
              }
              className="glass-input rounded-lg px-2.5 py-1 text-xs font-medium"
            >
              <option value="all">
                All Categories ({categoryStats.allCount})
              </option>
              <option value="petrol">
                Petrol ({categoryStats.petrolCount})
              </option>
              <option value="home">Home ({categoryStats.homeCount})</option>
              <option value="rapido">
                Rapido ({categoryStats.rapidoCount})
              </option>
              <option value="emi">EMI ({categoryStats.emiCount})</option>
              <option value="other">Other ({categoryStats.otherCount})</option>
            </select>

            <select
              aria-label="Filter expenses by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="glass-input rounded-lg px-2.5 py-1 text-xs font-medium"
            >
              <option value="all">All Status ({expenses.length})</option>
              {statusOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label} ({option.count})
                </option>
              ))}
            </select>

            <div className="relative flex items-center">
              <input
                type="date"
                aria-label="Filter expenses by date"
                title="Filter by date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="glass-input rounded-lg px-2.5 py-1 text-xs"
              />
              {dateFilter && (
                <button
                  type="button"
                  aria-label="Clear date filter"
                  onClick={() => setDateFilter("")}
                  className="ml-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-slate-500 hover:bg-white/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-200"
                >
                  ×
                </button>
              )}
            </div>

            <div className="relative min-w-[180px] flex-1 sm:w-56 sm:flex-none">
              <svg
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 104.5 4.5a7.5 7.5 0 0012.15 12.15z"
                />
              </svg>
              <input
                type="search"
                aria-label="Search expenses"
                placeholder="Search name, notes, amount..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="glass-input w-full rounded-lg py-1 pl-8 pr-7 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {!isCollapsed && (
        <>
          {/* Add new expense row form (inline on desktop; opened via '+' FAB on mobile) */}
          <AddExpenseForm
            idPrefix="new-expense"
            draft={addDraft}
            error={addError}
            onChange={updateAddDraft}
            onSubmit={handleAdd}
            className="glass-subsurface hidden space-y-3 rounded-xl p-3.5 md:block"
          />

      {expenses.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No expenses added for this month yet. Use the form above to add your
          first row.
        </p>
      ) : filteredExpenses.length === 0 ? (
        <div className="glass-subsurface flex flex-col items-center gap-2 rounded-xl py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          <span>
            {dateFilter
              ? `No matching expenses on ${formatShortDateLabel(dateFilter)}.`
              : searchQuery.trim()
                ? `No matching expenses for "${searchQuery.trim()}".`
                : activeStatusLabel
                  ? `No ${activeStatusLabel} expenses match the selected filters.`
                  : `No ${
                      categoryFilter === "petrol"
                        ? "Petrol"
                        : categoryFilter === "home"
                          ? "Home"
                          : categoryFilter === "emi"
                            ? "EMI"
                            : categoryFilter === "other"
                              ? "Other"
                              : "Rapido"
                    } expenses in this month.`}
          </span>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter("all");
              setStatusFilter("all");
              setDateFilter("");
              setSearchQuery("");
            }}
            className="glass-button rounded-lg px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400"
          >
            Show all expenses
          </button>
        </div>
      ) : (
        <>
          {/* Mobile card layout (< md) */}
          <div className="space-y-3 md:hidden">
            {filteredExpenses.map((expense) => {
              const isEditing = editingId === expense.id;
              const rowErrors = validateExpense(expense);

              if (isEditing) {
                return (
                  <article
                    key={expense.id}
                    className="space-y-3 rounded-xl border-2 border-blue-500/70 bg-blue-500/10 p-3.5 backdrop-blur-md dark:border-blue-400/60 dark:bg-blue-500/12"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                        Editing ID #{expense.id}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(expense.id)}
                          className="rounded-lg bg-emerald-600/90 px-2.5 py-1 text-xs font-medium text-white shadow-sm hover:bg-emerald-600"
                        >
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="glass-button rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          For
                        </label>
                        <input
                          type="text"
                          value={editDraft.name}
                          onChange={(e) =>
                            updateEditDraft({ name: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                          className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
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
                            className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                            Status
                          </label>
                          <select
                            value={editDraft.status}
                            onChange={(e) =>
                              updateEditDraft({ status: e.target.value })
                            }
                            className="glass-input w-full rounded-lg px-2 py-1.5 text-sm"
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
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          Date
                        </label>
                        <input
                          type="date"
                          value={editDraft.date}
                          onChange={(e) =>
                            updateEditDraft({ date: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                          className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          Notes
                        </label>
                        <input
                          type="text"
                          value={editDraft.notes}
                          onChange={(e) =>
                            updateEditDraft({ notes: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, expense.id)}
                          className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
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
                  className={`space-y-2.5 rounded-xl p-3.5 ${
                    rowErrors.length > 0
                      ? "border border-red-400/50 bg-red-500/10 backdrop-blur-md"
                      : "glass-subsurface"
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
                <tr className="border-b border-slate-200/70 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-white/10 dark:text-slate-400">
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
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                {filteredExpenses.map((expense) => {
                  const isEditing = editingId === expense.id;
                  const rowErrors = validateExpense(expense);

                  if (isEditing) {
                    return (
                      <Fragment key={expense.id}>
                        <tr className="bg-blue-500/10 dark:bg-blue-500/12">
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
                              className="glass-input w-full min-w-[120px] rounded-lg px-2 py-1"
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
                              className="glass-input w-24 rounded-lg px-2 py-1"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <select
                              aria-label="Expense status"
                              value={editDraft.status}
                              onChange={(e) =>
                                updateEditDraft({ status: e.target.value })
                              }
                              className="glass-input rounded-lg px-2 py-1"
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
                              className="glass-input rounded-lg px-2 py-1"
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
                              className="glass-input w-full min-w-[120px] rounded-lg px-2 py-1"
                            />
                          </td>
                          <td className="px-2 py-3 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEdit(expense.id)}
                                className="rounded-lg bg-emerald-600/90 px-2.5 py-1 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-600"
                              >
                                Update
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditing}
                                className="glass-button rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 transition dark:text-slate-200"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                        {editError && (
                          <tr className="bg-blue-500/10 dark:bg-blue-500/12">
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
                          ? "bg-red-500/10"
                          : "hover:bg-white/45 dark:hover:bg-white/[0.04]"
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
        </>
      )}

      {/* Mobile floating '+' button above MobileBottomNav */}
      <button
        type="button"
        aria-label="Add expense"
        onClick={() => {
          setAddError(null);
          setShowMobileAddModal(true);
        }}
        className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/35 transition hover:bg-blue-700 active:scale-95 md:hidden"
      >
        <svg
          className="h-6 w-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.4}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 4.5v15m7.5-7.5h-15"
          />
        </svg>
      </button>

      {showMobileAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:items-center md:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-add-expense-title"
        >
          <div className="glass-surface max-h-[88dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="mobile-add-expense-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Add Expense
              </h3>
              <button
                type="button"
                onClick={() => setShowMobileAddModal(false)}
                className="glass-button rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
            </div>
            <AddExpenseForm
              idPrefix="mobile-new-expense"
              draft={addDraft}
              error={addError}
              onChange={updateAddDraft}
              onSubmit={handleAdd}
              onCancel={() => setShowMobileAddModal(false)}
              className="space-y-3"
            />
          </div>
        </div>
      )}

      {showStatementModal && (
        <BankStatementModal
          existingExpenses={expenses}
          defaultDate={defaultDate}
          onClose={() => setShowStatementModal(false)}
          onImportExpenses={onAddExpensesBulk}
        />
      )}

      {showBulkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-add-title"
        >
          <div className="glass-surface w-full max-w-2xl space-y-4 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="bulk-add-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Bulk Add / Paste from Google Sheets
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Paste rows from Google Sheets or CSV (
                  <code>ID, FOR, AMOUNT, STATUS, NOTES, Date</code>).{" "}
                  <code>Completed</code> maps to <code>Paid</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="glass-button rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setBulkText(DEC_SHEET_SAMPLE)}
                className="glass-button rounded-lg px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
              >
                Load Dec 1–4 Sheet (15 rows)
              </button>
              {bulkText.trim() !== "" && (
                <button
                  type="button"
                  onClick={() => setBulkText("")}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  Clear
                </button>
              )}
            </div>

            <textarea
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Paste rows here, e.g.\n1\tSnacks (Home)\t65\tCompleted\t\t12/1/2026"}
              className="glass-input w-full rounded-xl p-3 font-mono text-xs"
            />

            {parsedBulk.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-300/60 bg-amber-50/70 p-2.5 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200">
                <p className="font-semibold">Warnings:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {parsedBulk.warnings.slice(0, 5).map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {parsedBulk.expenses.length > 0 && (
              <div className="glass-subsurface max-h-48 overflow-auto rounded-xl p-3 text-xs">
                <div className="mb-2 flex items-center justify-between font-medium text-slate-700 dark:text-slate-200">
                  <span>
                    Preview: {parsedBulk.expenses.length}{" "}
                    {parsedBulk.expenses.length === 1 ? "expense" : "expenses"}
                  </span>
                  <span className="tabular-nums">
                    Total: {bulkTotalAmount.toFixed(2)}
                  </span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-700/70 dark:text-slate-400">
                    <tr>
                      <th className="py-1 pr-2">For</th>
                      <th className="py-1 pr-2">Amount</th>
                      <th className="py-1 pr-2">Status</th>
                      <th className="py-1">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/60">
                    {parsedBulk.expenses.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-1 pr-2 font-medium text-slate-800 dark:text-slate-200">
                          {item.name}
                        </td>
                        <td className="py-1 pr-2 tabular-nums">
                          {item.amount.toFixed(2)}
                        </td>
                        <td className="py-1 pr-2">{item.status}</td>
                        <td className="py-1 tabular-nums text-slate-500 dark:text-slate-400">
                          {item.date || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="glass-button rounded-lg px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={parsedBulk.expenses.length === 0}
                onClick={handleConfirmBulkAdd}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Append {parsedBulk.expenses.length}{" "}
                {parsedBulk.expenses.length === 1 ? "Expense" : "Expenses"}
              </button>
            </div>
          </div>
        </div>
      )}
      {pendingDeleteExpense && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-expense-title"
        >
          <div className="glass-surface w-full max-w-md space-y-4 rounded-2xl p-5 shadow-2xl">
            <div className="space-y-1.5">
              <h3
                id="delete-expense-title"
                className="text-base font-semibold text-red-600 dark:text-red-400"
              >
                Delete Expense?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Are you sure you want to delete{" "}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {pendingDeleteExpense.name}
                </span>{" "}
                ({pendingDeleteExpense.amount.toFixed(2)}
                {pendingDeleteExpense.date
                  ? ` on ${formatShortDateLabel(pendingDeleteExpense.date)}`
                  : ""}
                )? This action cannot be undone unless you reload without saving
                to Drive.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteExpense(null)}
                className="glass-button rounded-lg px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {validationWarning && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="expense-warning-title"
        >
          <div className="glass-surface w-full max-w-sm space-y-4 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:bg-amber-400/15 dark:text-amber-400">
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m0 3.75h.008v.008H12v-.008zm9.303-3.376c.866 1.5-.217 3.374-1.948 3.374H4.645c-1.73 0-2.813-1.874-1.948-3.374L10.052 4.826c.866-1.5 3.032-1.5 3.898 0l7.353 12.748z"
                  />
                </svg>
              </span>
              <div className="space-y-1">
                <h3
                  id="expense-warning-title"
                  className="text-base font-semibold text-amber-700 dark:text-amber-300"
                >
                  Missing Required Details
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {validationWarning}
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setValidationWarning(null)}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
