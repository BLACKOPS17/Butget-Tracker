"use client";

import { useMemo, useRef, useState } from "react";
import {
  extractStatementTransactions,
  parseStatementTable,
  StatementColumnMapping,
} from "@/lib/bankStatement";
import { Expense, formatShortDateLabel } from "@/lib/budget";

interface BankStatementModalProps {
  existingExpenses: Expense[];
  defaultDate: string; // "YYYY-MM-DD" (first 7 chars = active month key)
  onClose: () => void;
  onImportExpenses: (expenses: Omit<Expense, "id">[]) => void;
}

/**
 * Optional client-side CSV/TSV Bank Statement importer.
 * Parses files strictly in browser memory with zero network uploads.
 */
export function BankStatementModal({
  existingExpenses,
  defaultDate,
  onClose,
  onImportExpenses,
}: BankStatementModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const activeMonthKey = defaultDate.slice(0, 7);

  const [fileName, setFileName] = useState<string>("");
  const [rawText, setRawText] = useState<string>("");
  const [showPasteBox, setShowPasteBox] = useState<boolean>(false);
  const [customMapping, setCustomMapping] =
    useState<StatementColumnMapping | null>(null);
  const [onlyActiveMonth, setOnlyActiveMonth] = useState<boolean>(true);
  const [showCredits, setShowCredits] = useState<boolean>(false);
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [nameOverrides, setNameOverrides] = useState<Record<string, string>>({});
  const [selectionOverrides, setSelectionOverrides] = useState<
    Record<string, boolean>
  >({});
  const [error, setError] = useState<string | null>(null);

  const parsedTable = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseStatementTable(rawText);
  }, [rawText]);

  const effectiveMapping: StatementColumnMapping | null =
    customMapping ?? parsedTable?.mapping ?? null;

  const allTransactions = useMemo(() => {
    if (!parsedTable || !effectiveMapping) return [];
    return extractStatementTransactions(
      parsedTable,
      effectiveMapping,
      existingExpenses
    );
  }, [parsedTable, effectiveMapping, existingExpenses]);

  const visibleTransactions = useMemo(() => {
    return allTransactions.filter((tx) => {
      if (!showCredits && tx.kind === "credit") return false;
      if (
        onlyActiveMonth &&
        activeMonthKey.length === 7 &&
        tx.date &&
        !tx.date.startsWith(`${activeMonthKey}-`)
      ) {
        return false;
      }
      return true;
    });
  }, [allTransactions, showCredits, onlyActiveMonth, activeMonthKey]);

  const isRowSelected = (rowKey: string, kind: "debit" | "credit", isDuplicate: boolean) => {
    if (rowKey in selectionOverrides) return selectionOverrides[rowKey];
    if (kind === "credit") return false;
    if (skipDuplicates && isDuplicate) return false;
    return true;
  };

  const selectedRows = useMemo(
    () =>
      visibleTransactions.filter((tx) => {
        if (tx.rowKey in selectionOverrides) {
          return selectionOverrides[tx.rowKey];
        }
        if (tx.kind === "credit") return false;
        if (skipDuplicates && tx.isDuplicate) return false;
        return true;
      }),
    [visibleTransactions, selectionOverrides, skipDuplicates]
  );

  const selectedTotal = useMemo(
    () => selectedRows.reduce((sum, tx) => sum + tx.amount, 0),
    [selectedRows]
  );

  const duplicateCount = useMemo(
    () => visibleTransactions.filter((tx) => tx.isDuplicate).length,
    [visibleTransactions]
  );

  function resetParsedState() {
    setCustomMapping(null);
    setNameOverrides({});
    setSelectionOverrides({});
    setError(null);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.name.toLowerCase().endsWith(".pdf")) {
      setError(
        "PDF statements are not supported yet. Please export your statement as CSV or Excel→CSV from your bank app/portal."
      );
      return;
    }

    try {
      const text = await file.text();
      if (!text.trim()) {
        setError("The selected file is empty.");
        return;
      }
      setFileName(file.name);
      setRawText(text);
      resetParsedState();
    } catch {
      setError("Could not read the selected file. Please try again.");
    }
  }

  function updateMapping(patch: Partial<StatementColumnMapping>) {
    if (!effectiveMapping) return;
    setCustomMapping({ ...effectiveMapping, ...patch });
    setSelectionOverrides({});
  }

  function setAllVisibleSelected(checked: boolean) {
    const next: Record<string, boolean> = { ...selectionOverrides };
    for (const tx of visibleTransactions) {
      next[tx.rowKey] = checked;
    }
    setSelectionOverrides(next);
  }

  function handleConfirmImport() {
    if (selectedRows.length === 0) return;

    const expensesToAdd: Omit<Expense, "id">[] = selectedRows.map((tx) => {
      const editedName = (nameOverrides[tx.rowKey] ?? tx.suggestedName).trim();
      return {
        name: editedName || "Bank Transaction",
        amount: tx.amount,
        status: "Paid",
        date: tx.date || defaultDate,
        notes: tx.rawDescription,
      };
    });

    onImportExpenses(expensesToAdd);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bank-statement-modal-title"
    >
      <div className="glass-surface flex max-h-[90dvh] w-full max-w-4xl flex-col gap-3.5 overflow-hidden rounded-2xl p-4 shadow-2xl sm:p-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="bank-statement-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Import Bank Statement (CSV / TSV)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Parsed 100% locally in your browser — your statement is never
              uploaded to any server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass-button rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Close
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto pr-1">
          {/* Step 1: Upload or Paste */}
          <div className="glass-subsurface flex flex-wrap items-center justify-between gap-2 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                Choose CSV / TSV File
              </button>
              <button
                type="button"
                onClick={() => setShowPasteBox((prev) => !prev)}
                className="glass-button rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                {showPasteBox ? "Hide Paste Box" : "Or Paste Text"}
              </button>
              {fileName && (
                <span className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {fileName}
                </span>
              )}
            </div>
            {rawText && (
              <button
                type="button"
                onClick={() => {
                  setRawText("");
                  setFileName("");
                  resetParsedState();
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>

          {showPasteBox && (
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setFileName("");
                resetParsedState();
              }}
              placeholder={
                "Paste bank statement CSV/TSV rows here, e.g.\nDate,Narration,Debit,Credit\n02/12/2026,UPI/PETROL PUMP,540.00,"
              }
              className="glass-input w-full rounded-xl p-3 font-mono text-xs"
            />
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-400/50 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {/* Step 2: Column Mapping */}
          {parsedTable && effectiveMapping && (
            <div className="glass-subsurface space-y-2.5 rounded-xl p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Column Mapping{" "}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    ({parsedTable.rows.length} rows detected · adjust if needed)
                  </span>
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Date
                  <select
                    value={effectiveMapping.dateCol}
                    onChange={(e) =>
                      updateMapping({ dateCol: Number(e.target.value) })
                    }
                    className="glass-input mt-1 w-full rounded-lg px-2 py-1 text-xs"
                  >
                    {parsedTable.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Description (For)
                  <select
                    value={effectiveMapping.descCol}
                    onChange={(e) =>
                      updateMapping({ descCol: Number(e.target.value) })
                    }
                    className="glass-input mt-1 w-full rounded-lg px-2 py-1 text-xs"
                  >
                    {parsedTable.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Debit / Amount
                  <select
                    value={effectiveMapping.debitCol}
                    onChange={(e) =>
                      updateMapping({ debitCol: Number(e.target.value) })
                    }
                    className="glass-input mt-1 w-full rounded-lg px-2 py-1 text-xs"
                  >
                    {parsedTable.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Credit (Optional)
                  <select
                    value={effectiveMapping.creditCol}
                    onChange={(e) =>
                      updateMapping({ creditCol: Number(e.target.value) })
                    }
                    className="glass-input mt-1 w-full rounded-lg px-2 py-1 text-xs"
                  >
                    <option value={-1}>— Single amount col —</option>
                    {parsedTable.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Dr/Cr Type (Optional)
                  <select
                    value={effectiveMapping.typeCol}
                    onChange={(e) =>
                      updateMapping({ typeCol: Number(e.target.value) })
                    }
                    className="glass-input mt-1 w-full rounded-lg px-2 py-1 text-xs"
                  >
                    <option value={-1}>— None —</option>
                    {parsedTable.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* Step 3: Filter toggles + Preview Table */}
          {parsedTable && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={onlyActiveMonth}
                      onChange={(e) => setOnlyActiveMonth(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Only {activeMonthKey}
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Skip duplicates
                    {duplicateCount > 0 ? ` (${duplicateCount})` : ""}
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={showCredits}
                      onChange={(e) => setShowCredits(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Show credits
                  </label>
                </div>

                {visibleTransactions.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAllVisibleSelected(true)}
                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Select all
                    </button>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={() => setAllVisibleSelected(false)}
                      className="text-xs font-medium text-slate-500 hover:underline dark:text-slate-400"
                    >
                      None
                    </button>
                  </div>
                )}
              </div>

              {visibleTransactions.length === 0 ? (
                <div className="glass-subsurface rounded-xl py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching transactions found. Try adjusting the column
                  mapping or unchecking &quot;Only {activeMonthKey}&quot;.
                </div>
              ) : (
                <div className="glass-subsurface max-h-64 overflow-auto rounded-xl">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-white/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500 backdrop-blur dark:bg-slate-900/90 dark:text-slate-400">
                      <tr className="border-b border-slate-200/70 dark:border-white/10">
                        <th className="w-9 px-2.5 py-2 text-center">Add</th>
                        <th className="px-2 py-2">Date</th>
                        <th className="px-2 py-2">For (editable)</th>
                        <th className="px-2 py-2">Type</th>
                        <th className="px-2.5 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                      {visibleTransactions.map((tx) => {
                        const checked = isRowSelected(
                          tx.rowKey,
                          tx.kind,
                          tx.isDuplicate
                        );
                        return (
                          <tr
                            key={tx.rowKey}
                            className={
                              checked
                                ? "bg-blue-500/[0.06] dark:bg-blue-500/[0.08]"
                                : "opacity-70"
                            }
                          >
                            <td className="px-2.5 py-2 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Include ${tx.suggestedName}`}
                                checked={checked}
                                onChange={(e) =>
                                  setSelectionOverrides((prev) => ({
                                    ...prev,
                                    [tx.rowKey]: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-300 text-blue-600"
                              />
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 tabular-nums text-slate-600 dark:text-slate-300">
                              {tx.date ? formatShortDateLabel(tx.date) : "—"}
                            </td>
                            <td className="px-2 py-2">
                              <div className="space-y-0.5">
                                <input
                                  type="text"
                                  value={
                                    nameOverrides[tx.rowKey] ?? tx.suggestedName
                                  }
                                  onChange={(e) =>
                                    setNameOverrides((prev) => ({
                                      ...prev,
                                      [tx.rowKey]: e.target.value,
                                    }))
                                  }
                                  title={tx.rawDescription}
                                  className="glass-input w-full rounded-md px-2 py-1 text-xs"
                                />
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                                  <span className="truncate max-w-[260px]">
                                    {tx.rawDescription}
                                  </span>
                                  {tx.isDuplicate && (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                      Possible duplicate
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  tx.kind === "debit"
                                    ? "bg-slate-900/10 text-slate-700 dark:bg-white/10 dark:text-slate-200"
                                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                }`}
                              >
                                {tx.kind === "debit" ? "Debit" : "Credit"}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {tx.amount.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-white/10">
          <p className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
            {selectedRows.length} selected · Total:{" "}
            <span className="font-bold text-slate-900 dark:text-white">
              {selectedTotal.toFixed(2)}
            </span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="glass-button rounded-lg px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedRows.length === 0}
              onClick={handleConfirmImport}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Append {selectedRows.length}{" "}
              {selectedRows.length === 1 ? "Expense" : "Expenses"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
