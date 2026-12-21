/**
 * Pure client-side bank statement parser for CSV / TSV / semicolon-delimited files.
 * Everything runs locally in the browser — statement data is never uploaded anywhere.
 */

import { Expense } from "@/lib/budget";

export type StatementDelimiter = "," | "\t" | ";";

export interface StatementColumnMapping {
  dateCol: number;
  descCol: number;
  debitCol: number; // Debit / Withdrawal OR single Amount column
  creditCol: number; // -1 when using a single Amount column
  typeCol: number; // Optional Dr/Cr column (-1 if none)
}

export interface ParsedStatementTable {
  delimiter: StatementDelimiter;
  headers: string[];
  rows: string[][];
  headerRowIndex: number;
  mapping: StatementColumnMapping;
}

export interface ParsedStatementTransaction {
  rowKey: string;
  date: string; // "YYYY-MM-DD" or ""
  rawDescription: string;
  suggestedName: string;
  amount: number;
  kind: "debit" | "credit";
  isDuplicate: boolean;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const HEADER_KEYWORDS = [
  "date",
  "txn",
  "value",
  "narration",
  "description",
  "particular",
  "remark",
  "detail",
  "debit",
  "withdrawal",
  "credit",
  "deposit",
  "amount",
  "balance",
  "chq",
  "ref",
];

/**
 * Splits a single delimited line respecting RFC 4180 double-quoted fields.
 */
export function splitDelimitedLine(
  line: string,
  delimiter: StatementDelimiter
): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Detects the most likely delimiter (tab, comma, or semicolon) from non-empty lines.
 */
function detectDelimiter(lines: string[]): StatementDelimiter {
  const sample = lines.slice(0, 30);
  const candidates: StatementDelimiter[] = ["\t", ",", ";"];
  let best: StatementDelimiter = ",";
  let bestScore = -1;

  for (const delimiter of candidates) {
    let score = 0;
    for (const line of sample) {
      const count = splitDelimitedLine(line, delimiter).length;
      if (count >= 3) {
        score += count;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = delimiter;
    }
  }

  return best;
}

function scoreHeaderRow(cells: string[]): number {
  let score = 0;
  for (const cell of cells) {
    const lower = cell.toLowerCase().trim();
    if (!lower) continue;
    for (const kw of HEADER_KEYWORDS) {
      if (lower.includes(kw)) {
        score += 1;
        break;
      }
    }
  }
  return score;
}

/**
 * Auto-detects column indexes from the located table header row.
 */
export function inferColumnMapping(headers: string[]): StatementColumnMapping {
  const findCol = (patterns: RegExp[], exclude: number[] = []): number => {
    for (let i = 0; i < headers.length; i++) {
      if (exclude.includes(i)) continue;
      const lower = headers[i].toLowerCase().trim();
      if (patterns.some((re) => re.test(lower))) {
        return i;
      }
    }
    return -1;
  };

  const dateCol = findCol([
    /^txn\s*date/,
    /^transaction\s*date/,
    /^value\s*date/,
    /^posting\s*date/,
    /date/,
  ]);

  const descCol = findCol(
    [/narration/, /description/, /particular/, /remark/, /merchant/, /detail/],
    dateCol >= 0 ? [dateCol] : []
  );

  let debitCol = findCol(
    [/debit/, /withdrawal/, /withdraw/, /\bdr\b/, /paid\s*out/],
    [dateCol, descCol].filter((v) => v >= 0)
  );

  const creditCol = findCol(
    [/credit/, /deposit/, /\bcr\b/, /paid\s*in/],
    [dateCol, descCol, debitCol].filter((v) => v >= 0)
  );

  const typeCol = findCol(
    [/^type$/, /dr\s*\/\s*cr/, /cr\s*\/\s*dr/, /txn\s*type/, /debit\s*\/\s*credit/],
    [dateCol, descCol, debitCol, creditCol].filter((v) => v >= 0)
  );

  // Fallback to a single "Amount" column when no dedicated debit column exists
  if (debitCol === -1) {
    debitCol = findCol(
      [/amount/, /\bamt\b/, /value/],
      [dateCol, descCol, creditCol, typeCol].filter((v) => v >= 0)
    );
  }

  return {
    dateCol: dateCol >= 0 ? dateCol : 0,
    descCol: descCol >= 0 ? descCol : Math.min(1, Math.max(0, headers.length - 1)),
    debitCol: debitCol >= 0 ? debitCol : Math.min(2, Math.max(0, headers.length - 1)),
    creditCol,
    typeCol,
  };
}

/**
 * Parses raw CSV / TSV text into a structured table, skipping bank preamble lines.
 */
export function parseStatementTable(rawText: string): ParsedStatementTable | null {
  const cleaned = rawText.replace(/^\uFEFF/, "");
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== "");

  if (lines.length === 0) return null;

  const delimiter = detectDelimiter(lines);
  const grid = lines.map((line) => splitDelimitedLine(line, delimiter));

  // Scan the first 35 rows for the best-scoring header row
  let headerRowIndex = 0;
  let bestScore = 0;
  const limit = Math.min(grid.length, 35);

  for (let i = 0; i < limit; i++) {
    const cells = grid[i];
    if (cells.length < 3) continue;
    const score = scoreHeaderRow(cells);
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = i;
    }
  }

  const rawHeaders = grid[headerRowIndex] ?? [];
  const hasRealHeader = bestScore >= 2;
  const headers = hasRealHeader
    ? rawHeaders.map((h, i) => h.trim() || `Column ${i + 1}`)
    : rawHeaders.map((_, i) => `Column ${i + 1}`);

  const rows = (hasRealHeader ? grid.slice(headerRowIndex + 1) : grid).filter(
    (row) => row.some((cell) => cell.trim() !== "")
  );

  const mapping = inferColumnMapping(headers);

  return {
    delimiter,
    headers,
    rows,
    headerRowIndex,
    mapping,
  };
}

/**
 * Normalizes common bank statement date formats into "YYYY-MM-DD".
 */
export function normalizeStatementDate(raw: string): string {
  const trimmed = raw.trim().replace(/['"]/g, "");
  if (!trimmed) return "";

  // Strip trailing timestamps like "02/12/2026 14:32:00"
  const datePart = trimmed.split(/[T\s]+(?=\d{1,2}:\d{2})/)[0].trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // DD Mon YYYY / DD-Mon-YY / DD Mon, YYYY
  const textMonthMatch = datePart.match(
    /^(\d{1,2})[\s\-/]+([A-Za-z]{3,4}),?[\s\-/]+(\d{2,4})$/
  );
  if (textMonthMatch) {
    const day = Number(textMonthMatch[1]);
    const month = MONTH_NAME_MAP[textMonthMatch[2].toLowerCase()];
    let year = Number(textMonthMatch[3]);
    if (year < 100) year += 2000;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YY (standard Indian bank format)
  const dmyMatch = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;

    // Default DD/MM/YYYY; swap if second > 12 (MM/DD/YYYY)
    const day = second > 12 ? second : first;
    const month = second > 12 ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return "";
}

/**
 * Parses a currency cell such as "₹1,250.00", "(540.00)", "540 Dr", or "-540".
 */
function parseStatementAmount(raw: string): {
  value: number;
  marker: "dr" | "cr" | null;
  isNegative: boolean;
} | null {
  let text = raw.trim();
  if (!text || text === "-" || text === "--" || text.toLowerCase() === "na") {
    return null;
  }

  let marker: "dr" | "cr" | null = null;
  if (/\bdr\.?\b/i.test(text)) marker = "dr";
  else if (/\bcr\.?\b/i.test(text)) marker = "cr";

  const isParenNegative = /^\(.*\)$/.test(text);
  text = text
    .replace(/\b(dr|cr)\.?\b/gi, "")
    .replace(/[₹$€£,\s()]/g, "");

  if (!text) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num === 0) return null;

  return {
    value: Math.round(Math.abs(num) * 100) / 100,
    marker,
    isNegative: isParenNegative || num < 0,
  };
}

/**
 * Turns noisy bank narrations into a concise display label while keeping raw text in notes.
 */
function simplifyDescription(raw: string): string {
  const trimmed = raw.replace(/\s+/g, " ").trim();
  if (!trimmed) return "Bank Transaction";
  if (trimmed.length <= 42) return trimmed;
  return `${trimmed.slice(0, 40).trim()}…`;
}

/**
 * Extracts debit/credit transactions from a parsed table using the chosen column mapping.
 */
export function extractStatementTransactions(
  table: ParsedStatementTable,
  mapping: StatementColumnMapping,
  existingExpenses: Expense[]
): ParsedStatementTransaction[] {
  const existingKeys = new Set<string>();
  for (const exp of existingExpenses) {
    if (exp.date) {
      existingKeys.add(`${exp.date}|${Number(exp.amount).toFixed(2)}`);
    }
  }

  const results: ParsedStatementTransaction[] = [];

  table.rows.forEach((row, index) => {
    const rawDate = row[mapping.dateCol] ?? "";
    const date = normalizeStatementDate(rawDate);
    const rawDescription = (row[mapping.descCol] ?? "").trim();

    // Skip footer/summary lines that lack both date and meaningful narration
    if (!date && rawDescription.length < 3) return;
    if (/^(opening|closing)\s+balance/i.test(rawDescription)) return;

    const debitParsed = parseStatementAmount(row[mapping.debitCol] ?? "");
    const creditParsed =
      mapping.creditCol >= 0
        ? parseStatementAmount(row[mapping.creditCol] ?? "")
        : null;

    let amount = 0;
    let kind: "debit" | "credit" | null = null;

    if (mapping.creditCol >= 0) {
      // Two-column mode (separate Debit & Credit columns)
      if (debitParsed && debitParsed.value > 0) {
        amount = debitParsed.value;
        kind = "debit";
      } else if (creditParsed && creditParsed.value > 0) {
        amount = creditParsed.value;
        kind = "credit";
      }
    } else if (debitParsed && debitParsed.value > 0) {
      // Single Amount column mode
      amount = debitParsed.value;
      const typeCell =
        mapping.typeCol >= 0 ? (row[mapping.typeCol] ?? "").toLowerCase() : "";

      if (/\b(cr|credit|deposit)\b/.test(typeCell) || debitParsed.marker === "cr") {
        kind = "credit";
      } else if (
        /\b(dr|debit|withdrawal)\b/.test(typeCell) ||
        debitParsed.marker === "dr" ||
        debitParsed.isNegative
      ) {
        kind = "debit";
      } else {
        // Unsigned single amount defaults to debit (expense) for easy review
        kind = "debit";
      }
    }

    if (!kind || amount <= 0) return;

    const isDuplicate =
      date !== "" && existingKeys.has(`${date}|${amount.toFixed(2)}`);

    results.push({
      rowKey: `stmt-${index}-${date}-${amount}`,
      date,
      rawDescription,
      suggestedName: simplifyDescription(rawDescription),
      amount,
      kind,
      isDuplicate,
    });
  });

  return results;
}
