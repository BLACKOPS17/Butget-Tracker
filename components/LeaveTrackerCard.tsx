"use client";

import { Fragment, useState } from "react";
import {
  DEFAULT_LEAVE_TYPES,
  formatShortDateLabel,
  getWeekdayName,
  LeaveEntry,
} from "@/lib/budget";

interface LeaveTrackerCardProps {
  leaves: LeaveEntry[];
  defaultDate: string;
  onAddLeave: (entry: Omit<LeaveEntry, "id">) => void;
  onUpdateLeave: (id: string, updated: Partial<LeaveEntry>) => void;
  onDeleteLeave: (id: string) => void;
}

interface LeaveDraft {
  type: string;
  date: string;
  day: string;
  hours: string;
  notes: string;
}

function createEmptyDraft(defaultDate: string): LeaveDraft {
  return {
    type: "Leave",
    date: defaultDate,
    day: getWeekdayName(defaultDate),
    hours: "",
    notes: "",
  };
}

function leaveToDraft(entry: LeaveEntry): LeaveDraft {
  return {
    type: entry.type,
    date: entry.date,
    day: entry.day || getWeekdayName(entry.date),
    hours: entry.hours,
    notes: entry.notes,
  };
}

function getTypeOptions(currentType: string): readonly string[] {
  return DEFAULT_LEAVE_TYPES.includes(
    currentType as (typeof DEFAULT_LEAVE_TYPES)[number]
  )
    ? DEFAULT_LEAVE_TYPES
    : [currentType, ...DEFAULT_LEAVE_TYPES];
}

function parseAndValidateLeaveDraft(
  draft: LeaveDraft
):
  | { value: Omit<LeaveEntry, "id">; error: null }
  | { value: null; error: string } {
  const trimmedType = draft.type.trim();
  if (trimmedType === "") {
    return { value: null, error: "Please select Leave or Permission." };
  }

  const trimmedDate = draft.date.trim();
  if (trimmedDate === "") {
    return { value: null, error: "Please select a date." };
  }

  const trimmedHours = draft.hours.trim();
  if (trimmedHours !== "") {
    const parsedHours = Number(trimmedHours);
    if (Number.isFinite(parsedHours) && parsedHours < 0) {
      return { value: null, error: "Hours cannot be negative." };
    }
  }

  const resolvedDay = draft.day.trim() || getWeekdayName(trimmedDate);

  return {
    value: {
      type: trimmedType,
      date: trimmedDate,
      day: resolvedDay,
      hours: trimmedHours,
      notes: draft.notes.trim(),
    },
    error: null,
  };
}

function LeaveTypeBadge({ type }: { type: string }) {
  const normalized = type.trim().toLowerCase();
  const tone =
    normalized === "leave"
      ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
      : normalized === "permission"
        ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
        : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}
    >
      {type}
    </span>
  );
}

/**
 * Monthly Leave / Permission note tracker matching the user's sheet columns:
 * ID, Leave / Permission, Date, Day, Hour (plus optional Notes).
 * Shown only when the user clicks the "Leave of This Month" switch ON.
 */
export function LeaveTrackerCard({
  leaves,
  defaultDate,
  onAddLeave,
  onUpdateLeave,
  onDeleteLeave,
}: LeaveTrackerCardProps) {
  const [addDraft, setAddDraft] = useState<LeaveDraft>(() =>
    createEmptyDraft(defaultDate)
  );
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<LeaveDraft>(() =>
    createEmptyDraft(defaultDate)
  );
  const [editError, setEditError] = useState<string | null>(null);

  const leaveCount = leaves.filter(
    (entry) => entry.type.trim().toLowerCase() === "leave"
  ).length;
  const permissionCount = leaves.filter(
    (entry) => entry.type.trim().toLowerCase() === "permission"
  ).length;

  function updateAddDraft(patch: Partial<LeaveDraft>) {
    setAddDraft((prev) => {
      const next = { ...prev, ...patch };
      if (patch.date !== undefined && patch.day === undefined) {
        next.day = getWeekdayName(patch.date);
      }
      return next;
    });
    if (addError) setAddError(null);
  }

  function updateEditDraft(patch: Partial<LeaveDraft>) {
    setEditDraft((prev) => {
      const next = { ...prev, ...patch };
      if (patch.date !== undefined && patch.day === undefined) {
        next.day = getWeekdayName(patch.date);
      }
      return next;
    });
    if (editError) setEditError(null);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const result = parseAndValidateLeaveDraft(addDraft);
    if (result.error !== null) {
      setAddError(result.error);
      return;
    }

    setAddError(null);
    onAddLeave(result.value);
    setAddDraft(createEmptyDraft(addDraft.date || defaultDate));
  }

  function startEditing(entry: LeaveEntry) {
    setEditingId(entry.id);
    setEditDraft(leaveToDraft(entry));
    setEditError(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditError(null);
  }

  function saveEdit(id: string) {
    const result = parseAndValidateLeaveDraft(editDraft);
    if (result.error !== null) {
      setEditError(result.error);
      return;
    }

    onUpdateLeave(id, result.value);
    setEditingId(null);
    setEditError(null);
  }

  function handleDelete(id: string) {
    if (editingId === id) {
      cancelEditing();
    }
    onDeleteLeave(id);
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
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Leave of This Month
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {leaves.length} {leaves.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
          Leaves: {leaveCount} · Permissions: {permissionCount}
        </span>
      </div>

      {/* Add Leave / Permission form */}
      <form
        onSubmit={handleAdd}
        noValidate
        className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-12">
          <div className="md:col-span-2">
            <label
              htmlFor="leave-type"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Leave / Permission
            </label>
            <select
              id="leave-type"
              value={addDraft.type}
              onChange={(e) => updateAddDraft({ type: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {DEFAULT_LEAVE_TYPES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="leave-date"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Date
            </label>
            <input
              id="leave-date"
              type="date"
              value={addDraft.date}
              onChange={(e) => updateAddDraft({ date: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="leave-day"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Day
            </label>
            <input
              id="leave-day"
              type="text"
              placeholder="Auto from date"
              value={addDraft.day}
              onChange={(e) => updateAddDraft({ day: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="leave-hour"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Hour
            </label>
            <input
              id="leave-hour"
              type="text"
              placeholder="e.g. 2 or Full day"
              value={addDraft.hours}
              onChange={(e) => updateAddDraft({ hours: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="leave-notes"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Notes
            </label>
            <input
              id="leave-notes"
              type="text"
              placeholder="Optional note"
              value={addDraft.notes}
              onChange={(e) => updateAddDraft({ notes: e.target.value })}
              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              className="w-full rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-red-700"
            >
              Add Entry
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

      {leaves.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No leave or permission notes recorded for this month yet.
        </p>
      ) : (
        <>
          {/* Mobile cards (< md) */}
          <div className="space-y-3 md:hidden">
            {leaves.map((entry) => {
              const isEditing = editingId === entry.id;

              if (isEditing) {
                return (
                  <article
                    key={entry.id}
                    className="space-y-2.5 rounded-lg border-2 border-blue-500 bg-blue-50/30 p-3.5 dark:bg-blue-950/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                        Editing ID #{entry.id}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(entry.id)}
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

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Leave / Permission
                        </label>
                        <select
                          value={editDraft.type}
                          onChange={(e) =>
                            updateEditDraft({ type: e.target.value })
                          }
                          className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                        >
                          {getTypeOptions(editDraft.type).map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Hour
                        </label>
                        <input
                          type="text"
                          value={editDraft.hours}
                          onChange={(e) =>
                            updateEditDraft({ hours: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                          className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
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
                          onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                          className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Day
                        </label>
                        <input
                          type="text"
                          value={editDraft.day}
                          onChange={(e) =>
                            updateEditDraft({ day: e.target.value })
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                          className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>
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
                        onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                        className="w-full rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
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
                  className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        #{entry.id}
                      </span>
                      <LeaveTypeBadge type={entry.type} />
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

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <span>
                      <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                        {formatShortDateLabel(entry.date)}
                      </strong>{" "}
                      ({entry.day || "—"})
                    </span>
                    <span>Hour: {entry.hours || "Full day"}</span>
                  </div>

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
                <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="px-2 py-2.5">ID</th>
                  <th className="px-2 py-2.5">Leave / Permission</th>
                  <th className="px-2 py-2.5">Date</th>
                  <th className="px-2 py-2.5">Day</th>
                  <th className="px-2 py-2.5">Hour</th>
                  <th className="px-2 py-2.5">Notes</th>
                  <th className="px-2 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {leaves.map((entry) => {
                  const isEditing = editingId === entry.id;

                  if (isEditing) {
                    return (
                      <Fragment key={entry.id}>
                        <tr className="bg-blue-50/40 dark:bg-blue-950/20">
                          <td className="px-2 py-3 align-top font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                            {entry.id}
                          </td>
                          <td className="px-2 py-3 align-top">
                            <select
                              aria-label="Leave or Permission type"
                              value={editDraft.type}
                              onChange={(e) =>
                                updateEditDraft({ type: e.target.value })
                              }
                              className="rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              {getTypeOptions(editDraft.type).map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="date"
                              aria-label="Leave date"
                              value={editDraft.date}
                              onChange={(e) =>
                                updateEditDraft({ date: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                              className="rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="text"
                              aria-label="Leave day"
                              value={editDraft.day}
                              onChange={(e) =>
                                updateEditDraft({ day: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                              className="w-28 rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="text"
                              aria-label="Leave hour"
                              value={editDraft.hours}
                              onChange={(e) =>
                                updateEditDraft({ hours: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                              className="w-24 rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top">
                            <input
                              type="text"
                              aria-label="Leave notes"
                              value={editDraft.notes}
                              onChange={(e) =>
                                updateEditDraft({ notes: e.target.value })
                              }
                              onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                              className="w-full min-w-[120px] rounded border border-zinc-300 bg-white px-2 py-1 text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </td>
                          <td className="px-2 py-3 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEdit(entry.id)}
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
                            <td colSpan={7} className="px-2 pb-3 pt-0">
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
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                    >
                      <td className="px-2 py-3 align-middle font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {entry.id}
                      </td>
                      <td className="px-2 py-3 align-middle">
                        <LeaveTypeBadge type={entry.type} />
                      </td>
                      <td className="px-2 py-3 align-middle whitespace-nowrap text-xs">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {formatShortDateLabel(entry.date)}
                        </span>
                        <span className="ml-1.5 font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                          {entry.date}
                        </span>
                      </td>
                      <td className="px-2 py-3 align-middle text-zinc-700 dark:text-zinc-300">
                        {entry.day || (
                          <span className="text-zinc-400 dark:text-zinc-600">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 align-middle text-zinc-700 dark:text-zinc-300">
                        {entry.hours || (
                          <span className="text-zinc-400 dark:text-zinc-600">
                            —
                          </span>
                        )}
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
