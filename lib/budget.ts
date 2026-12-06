/**
 * Core data types, normalization, validation, and migration helpers for Budget Tracker.
 *
 * Current format:
 *   {
 *     months: {
 *       "2026-09": {
 *         salary: number,
 *         extra?: number,
 *         expenses: Expense[],
 *         rapidoEarnings?: RapidoEarning[],
 *         leaves?: LeaveEntry[]
 *       },
 *       ...
 *     }
 *   }
 *
 * Backward-compatible legacy format:
 *   { salary: number, expenses: [{ id, name, amount, status, notes }] }
 */

export const DEFAULT_EXPENSE_STATUSES = ["Pending", "Paid"] as const;
export const DEFAULT_LEAVE_TYPES = ["Leave", "Permission"] as const;
const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface ExpenseEmi {
  totalMonths: number;
  monthsPaid: number;
}

export interface Expense {
  id: string;
  name: string;
  amount: number;
  status: string;
  notes: string;
  date?: string; // Optional "YYYY-MM-DD" for backward compatibility
  emi?: ExpenseEmi;
}

export interface RapidoEarning {
  id: string;
  date: string; // "YYYY-MM-DD"
  amount: number;
  notes: string;
}

export interface LeaveEntry {
  id: string;
  type: string; // "Leave" | "Permission"
  date: string; // "YYYY-MM-DD"
  day: string; // Weekday name derived from date (e.g. "Friday")
  hours: string; // e.g. "2", "1.5", or "" / "Full day"
  notes: string;
}

export interface MonthBudget {
  salary: number;
  extra: number;
  expenses: Expense[];
  rapidoEarnings: RapidoEarning[];
  leaves: LeaveEntry[];
}

export interface BudgetData {
  months: Record<string, MonthBudget>;
}

export interface MigrationResult {
  data: BudgetData;
  migrated: boolean;
}

export function createEmptyMonthBudget(): MonthBudget {
  return {
    salary: 0,
    extra: 0,
    expenses: [],
    rapidoEarnings: [],
    leaves: [],
  };
}

/**
 * Returns the local current month as "YYYY-MM" (e.g. "2026-12").
 * Only call inside browser effects or event handlers (not during SSR render).
 */
export function getCurrentMonthKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Returns the local current date as "YYYY-MM-DD".
 * Only call inside browser effects or event handlers (not during SSR render).
 */
export function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns a sensible default YYYY-MM-DD date inside `monthKey` (today if it's
 * the current month, otherwise the 1st of that month). Call in effects/handlers only.
 */
export function getDefaultDateForMonth(monthKey: string): string {
  const today = getTodayDateKey();
  if (monthKey && today.startsWith(`${monthKey}-`)) {
    return today;
  }
  if (isValidMonthKey(monthKey)) {
    return `${monthKey}-01`;
  }
  return today;
}

export function createEmptyBudgetData(monthKey: string): BudgetData {
  return {
    months: {
      [monthKey]: createEmptyMonthBudget(),
    },
  };
}

export function isValidMonthKey(value: string): boolean {
  return MONTH_KEY_REGEX.test(value);
}

/**
 * Sorts month keys chronologically descending (newest month first).
 */
export function sortMonthKeysDesc(keys: string[]): string[] {
  return [...keys].sort((a, b) => b.localeCompare(a));
}

/**
 * Computes the next month after a given "YYYY-MM" key using pure integer math.
 */
export function getNextMonthKey(monthKey: string): string {
  if (!isValidMonthKey(monthKey)) {
    return getCurrentMonthKey();
  }
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (month === 12) {
    return `${year + 1}-01`;
  }
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/**
 * Formats "2026-09" into a friendly label like "September 2026 (2026-09)".
 * Uses UTC so timezones never shift the month boundary.
 */
export function formatMonthLabel(monthKey: string): string {
  if (!isValidMonthKey(monthKey)) {
    return monthKey;
  }
  const [yearStr, monthStr] = monthKey.split("-");
  const date = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
  const label = new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  return `${label} (${monthKey})`;
}

/**
 * Formats "2026-12-03" into a short weekday/day label like "Thu, Dec 03".
 * Uses UTC so timezones never shift the day.
 */
export function formatShortDateLabel(dateKey: string): string {
  if (!DATE_KEY_REGEX.test(dateKey)) {
    return dateKey || "—";
  }
  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const date = new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr))
  );
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Returns the full weekday name (e.g. "Friday") for a "YYYY-MM-DD" string.
 * Uses UTC so timezones never shift the day.
 */
export function getWeekdayName(dateKey: string): string {
  if (!DATE_KEY_REGEX.test(dateKey)) {
    return "";
  }
  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const date = new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr))
  );
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Safely parses either a plain non-negative number ("911") or a "+" expression
 * ("796+115") without using eval(). Returns null if invalid or negative.
 */
export function parsePlusExpression(raw: string): {
  total: number;
  hasMultipleTerms: boolean;
} | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { total: 0, hasMultipleTerms: false };
  }

  const parts = trimmed.split("+");
  let sum = 0;

  for (const part of parts) {
    const token = part.trim();
    if (token === "") {
      return null;
    }
    const num = Number(token);
    if (!Number.isFinite(num) || num < 0) {
      return null;
    }
    sum += num;
  }

  return {
    total: Math.round(sum * 100) / 100,
    hasMultipleTerms: parts.length > 1,
  };
}

/**
 * Calculates the remaining amount to pay for an expense with EMI tracking:
 *   remainingMonths * monthlyInstallmentAmount
 */
export function getEmiRemainingAmount(expense: Expense): number {
  if (!expense.emi) return 0;
  const remainingMonths = Math.max(
    0,
    expense.emi.totalMonths - expense.emi.monthsPaid
  );
  const installment = Math.max(0, expense.amount);
  return remainingMonths * installment;
}

/**
 * Sums finite numeric `amount` values across a list of entries.
 */
function sumAmounts(items: Array<{ amount: number }>): number {
  return items.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
}

/**
 * Returns true when an expense row is marked as Paid and should be deducted from Balance.
 */
export function isExpensePaid(expense: Expense): boolean {
  return expense.status.trim().toLowerCase() === "paid";
}

/**
 * Computes monthly Paid/Pending expense totals and the combined Balance
 * (only Paid expenses are deducted from Salary + Extra + optional Rapido).
 */
export function getMonthTotals(
  salary: number,
  extra: number,
  expenses: Expense[],
  rapidoEarnings: RapidoEarning[],
  includeRapido: boolean
): {
  safeSalary: number;
  safeExtra: number;
  totalCash: number;
  paidExpenses: number;
  pendingExpenses: number;
  paidCount: number;
  pendingCount: number;
  totalExpenses: number;
  totalRapidoEarned: number;
  balance: number;
} {
  const safeSalary = Number.isFinite(salary) ? salary : 0;
  const safeExtra = Number.isFinite(extra) ? extra : 0;
  const paidItems = expenses.filter(isExpensePaid);
  const pendingItems = expenses.filter((item) => !isExpensePaid(item));
  const paidExpenses = sumAmounts(paidItems);
  const pendingExpenses = sumAmounts(pendingItems);
  const totalExpenses = paidExpenses + pendingExpenses;
  const totalRapidoEarned = sumAmounts(rapidoEarnings);
  const totalCash =
    safeSalary + safeExtra + (includeRapido ? totalRapidoEarned : 0);
  const balance = totalCash - paidExpenses;

  return {
    safeSalary,
    safeExtra,
    totalCash,
    paidExpenses,
    pendingExpenses,
    paidCount: paidItems.length,
    pendingCount: pendingItems.length,
    totalExpenses,
    totalRapidoEarned,
    balance,
  };
}

/**
 * Normalizes optional EMI metadata from raw JSON.
 */
export function normalizeExpenseEmi(raw: unknown): ExpenseEmi | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }

  const obj = raw as Record<string, unknown>;
  const totalRaw = Number(obj.totalMonths);
  if (!Number.isFinite(totalRaw) || totalRaw < 1) {
    return undefined;
  }

  const totalMonths = Math.max(1, Math.trunc(totalRaw));
  const paidRaw = Number(obj.monthsPaid);
  const monthsPaid = Number.isFinite(paidRaw)
    ? Math.min(totalMonths, Math.max(0, Math.trunc(paidRaw)))
    : 0;

  return { totalMonths, monthsPaid };
}

/**
 * Normalizes a single expense entry from raw JSON so missing fields or
 * numeric IDs from older budget.json files never crash the UI.
 */
export function normalizeExpense(raw: unknown, fallbackIndex: number): Expense {
  const item =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const parsedAmount = Number(item.amount);
  const emi = normalizeExpenseEmi(item.emi);

  const normalized: Expense = {
    id:
      item.id !== undefined && item.id !== null && String(item.id).trim() !== ""
        ? String(item.id)
        : String(fallbackIndex + 1),
    name: typeof item.name === "string" ? item.name : String(item.name ?? ""),
    amount: Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0,
    status:
      typeof item.status === "string" && item.status.trim() !== ""
        ? item.status
        : "Pending",
    notes:
      typeof item.notes === "string" ? item.notes : String(item.notes ?? ""),
  };

  const date =
    typeof item.date === "string" && item.date.trim() !== ""
      ? item.date.trim()
      : undefined;

  if (date) {
    normalized.date = date;
  }

  if (emi) {
    normalized.emi = emi;
  }

  return normalized;
}

/**
 * Normalizes a single Rapido earning entry from raw JSON.
 */
export function normalizeRapidoEarning(
  raw: unknown,
  fallbackIndex: number
): RapidoEarning {
  const item =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const parsedAmount = Number(item.amount);

  return {
    id:
      item.id !== undefined && item.id !== null && String(item.id).trim() !== ""
        ? String(item.id)
        : String(fallbackIndex + 1),
    date: typeof item.date === "string" ? item.date : String(item.date ?? ""),
    amount: Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0,
    notes:
      typeof item.notes === "string" ? item.notes : String(item.notes ?? ""),
  };
}

/**
 * Normalizes a single Leave / Permission entry from raw JSON.
 */
export function normalizeLeaveEntry(
  raw: unknown,
  fallbackIndex: number
): LeaveEntry {
  const item =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const date =
    typeof item.date === "string" ? item.date : String(item.date ?? "");
  const rawDay =
    typeof item.day === "string" ? item.day.trim() : String(item.day ?? "").trim();

  return {
    id:
      item.id !== undefined && item.id !== null && String(item.id).trim() !== ""
        ? String(item.id)
        : String(fallbackIndex + 1),
    type:
      typeof item.type === "string" && item.type.trim() !== ""
        ? item.type
        : "Leave",
    date,
    day: rawDay !== "" ? rawDay : getWeekdayName(date),
    hours:
      item.hours !== undefined && item.hours !== null
        ? String(item.hours)
        : "",
    notes:
      typeof item.notes === "string" ? item.notes : String(item.notes ?? ""),
  };
}

/**
 * Normalizes one month's { salary, extra, expenses, rapidoEarnings, leaves } object.
 */
export function normalizeMonthBudget(raw: unknown): MonthBudget {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createEmptyMonthBudget();
  }

  const obj = raw as Record<string, unknown>;
  const parsedSalary = Number(obj.salary);
  const parsedExtra = Number(obj.extra);
  const rawExpenses = Array.isArray(obj.expenses) ? obj.expenses : [];
  const rawRapido = Array.isArray(obj.rapidoEarnings) ? obj.rapidoEarnings : [];
  const rawLeaves = Array.isArray(obj.leaves) ? obj.leaves : [];

  return {
    salary: Number.isFinite(parsedSalary) && parsedSalary >= 0 ? parsedSalary : 0,
    extra: Number.isFinite(parsedExtra) && parsedExtra >= 0 ? parsedExtra : 0,
    expenses: rawExpenses.map((item, idx) => normalizeExpense(item, idx)),
    rapidoEarnings: rawRapido.map((item, idx) =>
      normalizeRapidoEarning(item, idx)
    ),
    leaves: rawLeaves.map((item, idx) => normalizeLeaveEntry(item, idx)),
  };
}

/**
 * Migrates raw JSON from Drive (or an imported file) into the multi-month format.
 * If the old format `{ salary, expenses }` is detected, it loads all entries into
 * `fallbackMonthKey` (defaulting to the current month) with zero data loss.
 */
export function migrateBudgetData(
  raw: unknown,
  fallbackMonthKey: string = getCurrentMonthKey()
): MigrationResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      data: createEmptyBudgetData(fallbackMonthKey),
      migrated: false,
    };
  }

  const obj = raw as Record<string, unknown>;

  // New format: { months: { "YYYY-MM": { salary, expenses, rapidoEarnings? } } }
  if (obj.months && typeof obj.months === "object" && !Array.isArray(obj.months)) {
    const rawMonths = obj.months as Record<string, unknown>;
    const normalizedMonths: Record<string, MonthBudget> = {};

    for (const [monthKey, monthValue] of Object.entries(rawMonths)) {
      if (monthKey.trim() !== "") {
        normalizedMonths[monthKey] = normalizeMonthBudget(monthValue);
      }
    }

    if (Object.keys(normalizedMonths).length === 0) {
      normalizedMonths[fallbackMonthKey] = createEmptyMonthBudget();
    }

    return {
      data: { months: normalizedMonths },
      migrated: false,
    };
  }

  // Legacy format: { salary, expenses } -> place into the current month
  if ("salary" in obj || "expenses" in obj) {
    return {
      data: {
        months: {
          [fallbackMonthKey]: normalizeMonthBudget(obj),
        },
      },
      migrated: true,
    };
  }

  return {
    data: createEmptyBudgetData(fallbackMonthKey),
    migrated: false,
  };
}

/**
 * Validates a single expense row and returns a list of human-readable issues.
 */
export function validateExpense(expense: Expense): string[] {
  const errors: string[] = [];

  if (expense.name.trim() === "") {
    errors.push("Name cannot be empty.");
  }

  if (!Number.isFinite(expense.amount) || expense.amount < 0) {
    errors.push("Amount cannot be negative.");
  }

  if (expense.emi) {
    if (!Number.isInteger(expense.emi.totalMonths) || expense.emi.totalMonths < 1) {
      errors.push("EMI total months must be at least 1.");
    }
    if (
      !Number.isInteger(expense.emi.monthsPaid) ||
      expense.emi.monthsPaid < 0 ||
      expense.emi.monthsPaid > expense.emi.totalMonths
    ) {
      errors.push("EMI months paid must be between 0 and total months.");
    }
  }

  return errors;
}

/**
 * Validates a single Rapido earning entry.
 */
export function validateRapidoEarning(entry: RapidoEarning): string[] {
  const errors: string[] = [];

  if (entry.date.trim() === "") {
    errors.push("Date is required.");
  }

  if (!Number.isFinite(entry.amount) || entry.amount < 0) {
    errors.push("Amount cannot be negative.");
  }

  return errors;
}

/**
 * Validates a single Leave / Permission entry.
 */
export function validateLeaveEntry(entry: LeaveEntry): string[] {
  const errors: string[] = [];

  if (entry.type.trim() === "") {
    errors.push("Leave / Permission type cannot be empty.");
  }

  if (entry.date.trim() === "") {
    errors.push("Date is required.");
  }

  const trimmedHours = entry.hours.trim();
  if (trimmedHours !== "") {
    const parsedHours = Number(trimmedHours);
    if (Number.isFinite(parsedHours) && parsedHours < 0) {
      errors.push("Hours cannot be negative.");
    }
  }

  return errors;
}

/**
 * Validates all months in a BudgetData object before saving to Drive.
 */
export function validateBudgetData(data: BudgetData): string[] {
  const errors: string[] = [];

  for (const [monthKey, monthBudget] of Object.entries(data.months)) {
    if (!Number.isFinite(monthBudget.salary) || monthBudget.salary < 0) {
      errors.push(`${monthKey}: Salary cannot be negative.`);
    }

    if (!Number.isFinite(monthBudget.extra) || monthBudget.extra < 0) {
      errors.push(`${monthKey}: Extra amount cannot be negative.`);
    }

    for (const expense of monthBudget.expenses) {
      const rowErrors = validateExpense(expense);
      for (const issue of rowErrors) {
        errors.push(`${monthKey} (ID ${expense.id}): ${issue}`);
      }
    }

    for (const entry of monthBudget.rapidoEarnings) {
      const rapidoErrors = validateRapidoEarning(entry);
      for (const issue of rapidoErrors) {
        errors.push(`${monthKey} (Rapido #${entry.id}): ${issue}`);
      }
    }

    for (const entry of monthBudget.leaves) {
      const leaveErrors = validateLeaveEntry(entry);
      for (const issue of leaveErrors) {
        errors.push(`${monthKey} (Leave #${entry.id}): ${issue}`);
      }
    }
  }

  return errors;
}
