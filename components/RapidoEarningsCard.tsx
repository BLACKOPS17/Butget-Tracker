"use client";

import { Fragment, useState } from "react";
import {
  formatShortDateLabel,
  parsePlusExpression,
  RapidoEarning,
} from "@/lib/budget";

interface RapidoEarningsCardProps {
  earnings: RapidoEarning[];
  defaultDate: string;
  onAddEarning: (entry: Omit<RapidoEarning, "id">) => void;
  onUpdateEarning: (id: string, updated: Partial<RapidoEarning>) => void;
  onDeleteEarning: (id: string) => void;
}

interface RapidoDraft {
  date: string;
  amount: string;
  notes: string;
}

function parseAndValidateRapidoDraft(
  draft: RapidoDraft
):
  | { value: Omit<RapidoEarning, "id">; error: null }
  | { value: null; error: string } {
  const trimmedDate = draft.date.trim();
  if (trimmedDate === "") {
    return { value: null, error: "Please select a date." };
  }

  const parsed = parsePlusExpression(draft.amount);
  if (parsed === null) {
    return {
      value: null,
      error: "Enter a valid non-negative amount (e.g. 500 or 796+115).",
    };
  }

  // If the user entered a sum like "796+115" and left notes empty, preserve the breakdown
  const notes =
    draft.notes.trim() !== ""
      ? draft.notes.trim()
      : parsed.hasMultipleTerms
        ? draft.amount.trim()
        : "";

  return {
    value: {
      date: trimmedDate,
      amount: parsed.total,
      notes,
    },
    error: null,
  };
}

/**
 * Compact section placed below the Expenses table to track Rapido earnings
 * separately from Salary and monthly Balance.
 */
export function RapidoEarningsCard({
  earnings,
  defaultDate,
  onAddEarning,
  onUpdateEarning,
  onDeleteEarning,
}: RapidoEarningsCardProps) {
  const [addDraft, setAddDraft] = useState<RapidoDraft>({
    date: defaultDate,
    amount: "",
    notes: "",
  });
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<RapidoDraft>({
    date: defaultDate,
    amount: "",
    notes: "",
  });
  const [editError, setEditError] = useState<string | null>(null);

  const totalEarned = earnings.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );

  const sortedEarnings = [...earnings].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const addPreview = parsePlusExpression(addDraft.amount);

  function updateAddDraft(patch: Partial<RapidoDraft>) {
    setAddDraft((prev) => ({ ...prev, ...patch }));
    if (addError) setAddError(null);
  }

  function updateEditDraft(patch: Partial<RapidoDraft>) {
    setEditDraft((prev) => ({ ...prev, ...patch }));
    if (editError) setEditError(null);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const result = parseAndValidateRapidoDraft(addDraft);
    if (result.error !== null) {
      setAddError(result.error);
      return;
    }

    setAddError(null);
    onAddEarning(result.value);
    setAddDraft({
      date: addDraft.date || defaultDate,
      amount: "",
      notes: "",
    });
  }

  function startEditing(entry: RapidoEarning) {
    setEditingId(entry.id);
    setEditDraft({
      date: entry.date,
      amount: String(entry.amount),
      notes: entry.notes,
    });
    setEditError(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditError(null);
  }

  function saveEdit(id: string) {
    const result = parseAndValidateRapidoDraft(editDraft);
    if (result.error !== null) {
      setEditError(result.error);
      return;
    }

    onUpdateEarning(id, result.value);
    setEditingId(null);
    setEditError(null);
  }

  function handleDelete(id: string) {
    if (editingId === id) {
      cancelEditing();
    }
    onDeleteEarning(id);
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Rapido Earnings
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {earnings.length} {earnings.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        <span className="inline-flex items-center rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-amber-900 ring-1 ring-amber-400/35 backdrop-blur-sm dark:bg-amber-400/15 dark:text-yellow-300 dark:ring-amber-300/25">
          Total: {totalEarned.toFixed(2)}
        </span>
      </div>

      {/* Add Rapido earning form */}
      <form
        onSubmit={handleAdd}
        noValidate
        className="glass-subsurface space-y-2 rounded-xl p-3.5"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-3">
            <label
              htmlFor="rapido-date"
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Date
            </label>
            <input
              id="rapido-date"
              type="date"
              value={addDraft.date}
              onChange={(e) => updateAddDraft({ date: e.target.value })}
              className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="rapido-amount"
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Rapido amount earned
            </label>
            <input
              id="rapido-amount"
              type="text"
              inputMode="decimal"
              placeholder="e.g. 500 or 796+115"
              value={addDraft.amount}
              onChange={(e) => updateAddDraft({ amount: e.target.value })}
              className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
            />
            {addPreview?.hasMultipleTerms && (
              <p className="mt-1 text-[11px] font-medium tabular-nums text-blue-600 dark:text-blue-400">
                = {addPreview.total.toFixed(2)}
              </p>
            )}
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="rapido-notes"
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Notes
            </label>
            <input
              id="rapido-notes"
              type="text"
              placeholder="Optional (e.g. rides breakdown)"
              value={addDraft.notes}
              onChange={(e) => updateAddDraft({ notes: e.target.value })}
              className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              className="w-full rounded-lg bg-yellow-400/95 px-3 py-1.5 text-sm font-semibold text-slate-950 shadow-sm shadow-yellow-500/20 backdrop-blur-sm transition hover:bg-yellow-400"
            >
              Add Earning
            </button>
          </div>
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

      {sortedEarnings.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No Rapido earnings recorded for this month yet.
        </p>
      ) : (
        <>
          {/* Mobile cards (< md) */}
          <div className="space-y-3 md:hidden">
            {sortedEarnings.map((entry) => {
              const isEditing = editingId === entry.id;

              if (isEditing) {
                const editPreview = parsePlusExpression(editDraft.amount);

                return (
                  <article
                    key={entry.id}
                    className="space-y-2.5 rounded-xl border-2 border-blue-500/70 bg-blue-500/10 p-3.5 backdrop-blur-md dark:border-blue-400/60 dark:bg-blue-500/12"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                        Editing Entry
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(entry.id)}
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

                    <div className="grid grid-cols-2 gap-2">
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
                          onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                          className="glass-input w-full rounded-lg px-2 py-1.5 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          Amount
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editDraft.amount}
                          onChange={(e) =>
                            updateEditDraft({ amount: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                          className="glass-input w-full rounded-lg px-2 py-1.5 text-sm"
                        />
                        {editPreview?.hasMultipleTerms && (
                          <p className="mt-1 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                            = {editPreview.total.toFixed(2)}
                          </p>
                        )}
                      </div>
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
                        onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                        className="glass-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                      />
                    </div>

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
                  key={entry.id}
                  className="glass-subsurface space-y-1.5 rounded-xl p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {formatShortDateLabel(entry.date)}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {entry.date}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditing(entry)}
                        className="rounded px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(entry.id)}
                        className="rounded px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <p className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {entry.amount.toFixed(2)}
                  </p>

                  {entry.notes && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {entry.notes}
                    </p>
                  )}
                </article>
              );
            })}
          </div>

          {/* Desktop table (>= md) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/70 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-white/10 dark:text-slate-400">
                  <th className="px-2 py-2.5">Date</th>
                  <th className="px-2 py-2.5">Rapido Amount Earned</th>
                  <th className="px-2 py-2.5">Notes</th>
                  <th className="px-2 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                {sortedEarnings.map((entry) => {
                  const isEditing = editingId === entry.id;

                  if (isEditing) {
                    const editPreview = parsePlusExpression(editDraft.amount);

                    return (
                      <Fragment key={entry.id}>
                        <tr className="bg-blue-500/10 dark:bg-blue-500/12">
                          <td className="px-2 py-3 align-top">
                            <input
                              type="date"
                              aria-label="Rapido earning date"
                              value={editDraft.date}
                              onChange={(e) =>
                                updateEditDraft({ date: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                              className="glass-input rounded-lg px-2 py-1"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="Rapido amount earned"
                              value={editDraft.amount}
                              onChange={(e) =>
                                updateEditDraft({ amount: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                              className="glass-input w-36 rounded-lg px-2 py-1"
                            />
                            {editPreview?.hasMultipleTerms && (
                              <p className="mt-1 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                = {editPreview.total.toFixed(2)}
                              </p>
                            )}
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="text"
                              aria-label="Rapido notes"
                              value={editDraft.notes}
                              onChange={(e) =>
                                updateEditDraft({ notes: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                              className="glass-input w-full min-w-[160px] rounded-lg px-2 py-1"
                            />
                          </td>
                          <td className="px-2 py-3 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEdit(entry.id)}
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
                            <td colSpan={4} className="px-2 pb-3 pt-0">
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
                      key={entry.id}
                      className="hover:bg-white/45 dark:hover:bg-white/[0.04]"
                    >
                      <td className="px-2 py-3 align-middle">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {formatShortDateLabel(entry.date)}
                        </span>
                        <span className="ml-2 font-mono text-xs text-zinc-400 dark:text-zinc-500">
                          {entry.date}
                        </span>
                      </td>
                      <td className="px-2 py-3 align-middle font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {entry.amount.toFixed(2)}
                      </td>
                      <td className="px-2 py-3 align-middle text-zinc-600 dark:text-zinc-400">
                        {entry.notes || (
                          <span className="text-zinc-400 dark:text-zinc-600">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 align-middle text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditing(entry)}
                            className="rounded px-2.5 py-1 text-xs font-medium text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(entry.id)}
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
