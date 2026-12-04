import {
  BudgetData,
  getCurrentMonthKey,
  getEmiRemainingAmount,
  migrateBudgetData,
  MigrationResult,
} from "@/lib/budget";

/**
 * Triggers a browser file download from an in-memory string (no server needed).
 */
function triggerBrowserDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Escapes a single CSV cell according to RFC 4180.
 */
function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Downloads the full multi-month budget data as formatted JSON.
 */
export function downloadBudgetJson(data: BudgetData): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const json = JSON.stringify(data, null, 2);
  triggerBrowserDownload(
    json,
    `budget-${dateStamp}.json`,
    "application/json;charset=utf-8;"
  );
}

/**
 * Converts all months, expenses, Rapido earnings, and leave notes into CSV text.
 */
export function budgetToCsv(data: BudgetData): string {
  const headers = [
    "Entry Type",
    "Month",
    "Salary",
    "ID",
    "For",
    "Amount",
    "Status",
    "Date",
    "Day",
    "Hour",
    "EMI Paid",
    "EMI Total",
    "EMI Remaining",
    "Notes",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(",")];
  const sortedMonths = Object.keys(data.months).sort();

  for (const monthKey of sortedMonths) {
    const month = data.months[monthKey];
    if (!month) continue;

    if (
      month.expenses.length === 0 &&
      month.rapidoEarnings.length === 0 &&
      month.leaves.length === 0
    ) {
      rows.push(
        [
          "Summary",
          monthKey,
          month.salary,
          "",
          "",
          0,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
      continue;
    }

    for (const expense of month.expenses) {
      const emiPaid = expense.emi ? expense.emi.monthsPaid : "";
      const emiTotal = expense.emi ? expense.emi.totalMonths : "";
      const emiRemaining = expense.emi
        ? getEmiRemainingAmount(expense).toFixed(2)
        : "";

      rows.push(
        [
          "Expense",
          monthKey,
          month.salary,
          expense.id,
          expense.name,
          expense.amount,
          expense.status,
          expense.date ?? "",
          "",
          "",
          emiPaid,
          emiTotal,
          emiRemaining,
          expense.notes,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    for (const entry of month.rapidoEarnings) {
      rows.push(
        [
          "Rapido",
          monthKey,
          month.salary,
          entry.id,
          "Rapido earned",
          entry.amount,
          "Earned",
          entry.date,
          "",
          "",
          "",
          "",
          "",
          entry.notes,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    for (const leave of month.leaves) {
      rows.push(
        [
          "Leave",
          monthKey,
          month.salary,
          leave.id,
          leave.type,
          "",
          leave.type,
          leave.date,
          leave.day,
          leave.hours,
          "",
          "",
          "",
          leave.notes,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return rows.join("\r\n");
}

export function downloadBudgetCsv(data: BudgetData): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const csv = budgetToCsv(data);
  triggerBrowserDownload(
    csv,
    `budget-${dateStamp}.csv`,
    "text/csv;charset=utf-8;"
  );
}

/**
 * Validates raw salary, expenses, and Rapido earnings before migration so
 * malformed negative values in an imported JSON file are rejected cleanly.
 */
function assertRawMonthValuesValid(
  monthLabel: string,
  rawMonth: unknown
): void {
  if (!rawMonth || typeof rawMonth !== "object" || Array.isArray(rawMonth)) {
    throw new Error(`Invalid month entry for "${monthLabel}".`);
  }

  const obj = rawMonth as Record<string, unknown>;
  if (obj.salary !== undefined) {
    const salary = Number(obj.salary);
    if (!Number.isFinite(salary) || salary < 0) {
      throw new Error(
        `Invalid budget JSON (${monthLabel}): salary cannot be negative.`
      );
    }
  }

  if (obj.expenses !== undefined) {
    if (!Array.isArray(obj.expenses)) {
      throw new Error(
        `Invalid budget JSON (${monthLabel}): expenses must be an array.`
      );
    }

    obj.expenses.forEach((rawExpense, index) => {
      if (
        !rawExpense ||
        typeof rawExpense !== "object" ||
        Array.isArray(rawExpense)
      ) {
        throw new Error(
          `Invalid budget JSON (${monthLabel}, row #${index + 1}): expected an object.`
        );
      }

      const item = rawExpense as Record<string, unknown>;
      const name = typeof item.name === "string" ? item.name.trim() : "";
      if (name === "") {
        throw new Error(
          `Invalid budget JSON (${monthLabel}, row #${index + 1}): expense name cannot be empty.`
        );
      }

      const amount = Number(item.amount ?? 0);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new Error(
          `Invalid budget JSON (${monthLabel}, "${name}"): amount cannot be negative.`
        );
      }
    });
  }

  if (obj.rapidoEarnings !== undefined) {
    if (!Array.isArray(obj.rapidoEarnings)) {
      throw new Error(
        `Invalid budget JSON (${monthLabel}): rapidoEarnings must be an array.`
      );
    }

    obj.rapidoEarnings.forEach((rawEntry, index) => {
      if (
        !rawEntry ||
        typeof rawEntry !== "object" ||
        Array.isArray(rawEntry)
      ) {
        throw new Error(
          `Invalid budget JSON (${monthLabel}, Rapido #${index + 1}): expected an object.`
        );
      }

      const item = rawEntry as Record<string, unknown>;
      const amount = Number(item.amount ?? 0);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new Error(
          `Invalid budget JSON (${monthLabel}, Rapido #${index + 1}): amount cannot be negative.`
        );
      }
    });
  }

  if (obj.leaves !== undefined) {
    if (!Array.isArray(obj.leaves)) {
      throw new Error(
        `Invalid budget JSON (${monthLabel}): leaves must be an array.`
      );
    }

    obj.leaves.forEach((rawLeave, index) => {
      if (
        !rawLeave ||
        typeof rawLeave !== "object" ||
        Array.isArray(rawLeave)
      ) {
        throw new Error(
          `Invalid budget JSON (${monthLabel}, Leave #${index + 1}): expected an object.`
        );
      }

      const item = rawLeave as Record<string, unknown>;
      if (item.hours !== undefined && String(item.hours).trim() !== "") {
        const hoursNum = Number(item.hours);
        if (Number.isFinite(hoursNum) && hoursNum < 0) {
          throw new Error(
            `Invalid budget JSON (${monthLabel}, Leave #${index + 1}): hours cannot be negative.`
          );
        }
      }
    });
  }
}

/**
 * Parses and validates an imported JSON file.
 * Supports both the current `{ months: ... }` format and the legacy `{ salary, expenses }` format.
 */
export function parseImportedBudgetJson(jsonText: string): MigrationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      "Invalid budget JSON: expected an object with 'months' or 'salary'/'expenses'."
    );
  }

  const obj = parsed as Record<string, unknown>;
  const hasMonths = "months" in obj;
  const hasLegacy = "salary" in obj || "expenses" in obj;

  if (!hasMonths && !hasLegacy) {
    throw new Error(
      "Unrecognized budget JSON format. Expected { months: ... } or { salary, expenses }."
    );
  }

  if (hasMonths) {
    if (
      !obj.months ||
      typeof obj.months !== "object" ||
      Array.isArray(obj.months)
    ) {
      throw new Error("Invalid budget JSON: 'months' must be an object.");
    }
    for (const [monthKey, monthValue] of Object.entries(
      obj.months as Record<string, unknown>
    )) {
      assertRawMonthValuesValid(monthKey, monthValue);
    }
  } else {
    assertRawMonthValuesValid("legacy root", obj);
  }

  return migrateBudgetData(parsed, getCurrentMonthKey());
}
