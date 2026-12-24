"use client";

import { useMemo, useState } from "react";
import {
  BudgetData,
  ExpenseCategoryKey,
  formatMonthLabel,
  getDailyCashFlow,
  getEmiSummary,
  getExpenseCategoryTotals,
  getMonthlyTrend,
  getMonthTotals,
} from "@/lib/budget";

interface DashboardViewProps {
  budget: BudgetData;
  monthKeys: string[];
  activeMonthKey: string;
  showRapido: boolean;
  onSelectMonth: (monthKey: string) => void;
}

const CATEGORY_COLORS: Record<
  ExpenseCategoryKey,
  { stroke: string; fill: string; dot: string; text: string; bg: string }
> = {
  home: {
    stroke: "#3b82f6",
    fill: "rgba(59, 130, 246, 0.16)",
    dot: "bg-blue-500",
    text: "text-blue-700 dark:text-blue-300",
    bg: "bg-blue-500/10 border-blue-400/40 dark:border-blue-400/30",
  },
  petrol: {
    stroke: "#f97316",
    fill: "rgba(249, 115, 22, 0.16)",
    dot: "bg-orange-500",
    text: "text-orange-700 dark:text-orange-300",
    bg: "bg-orange-500/10 border-orange-400/40 dark:border-orange-400/30",
  },
  rapido: {
    stroke: "#f59e0b",
    fill: "rgba(245, 158, 11, 0.18)",
    dot: "bg-amber-400",
    text: "text-amber-700 dark:text-amber-300",
    bg: "bg-amber-400/15 border-amber-400/40 dark:border-amber-300/30",
  },
  emi: {
    stroke: "#6366f1",
    fill: "rgba(99, 102, 241, 0.16)",
    dot: "bg-indigo-500",
    text: "text-indigo-700 dark:text-indigo-300",
    bg: "bg-indigo-500/10 border-indigo-400/40 dark:border-indigo-400/30",
  },
  other: {
    stroke: "#8b5cf6",
    fill: "rgba(139, 92, 246, 0.16)",
    dot: "bg-violet-500",
    text: "text-violet-700 dark:text-violet-300",
    bg: "bg-violet-500/10 border-violet-400/40 dark:border-violet-400/30",
  },
};

function formatCurrency(value: number): string {
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function getNiceAxisMax(rawMax: number): number {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return 1000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceFactor: number;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 4) niceFactor = 4;
  else if (normalized <= 5) niceFactor = 5;
  else if (normalized <= 8) niceFactor = 8;
  else niceFactor = 10;
  return niceFactor * magnitude;
}

function formatAxisTick(value: number): string {
  if (value === 0) return "0";
  return Math.round(value).toLocaleString("en-IN");
}

function formatCompactCurrency(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1)}k`;
  return `${sign}${Math.round(abs)}`;
}

function formatPct(part: number, total: number): string {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) {
    return "0%";
  }
  return `${((part / total) * 100).toFixed(1)}%`;
}

function strokeWidthFor(value: number, maxValue: number): number {
  if (value <= 0 || maxValue <= 0) return 1.5;
  return Math.max(2.5, Math.min(20, (value / maxValue) * 20));
}

function bezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

interface FlowNodeItem {
  id: string;
  label: string;
  amount: number;
  color: string;
  pctBase: number;
  sublabel?: string;
}

interface DailyBarPoint {
  date: string;
  label: string;
  value: number;
  subDetail?: string;
}

interface DailyBarChartProps {
  title: string;
  subtitle: string;
  legendLabel: string;
  detailLabel: string;
  emptyMessage: string;
  points: DailyBarPoint[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  totalValue: number;
  barClassName: string;
  dotClassName: string;
  valueTextClassName: string;
  detailTextClassName: string;
  axisAriaLabel: string;
}

/**
 * Reusable single-series daily bar chart.
 * Each day renders its bar, compact value label, and date label inside the
 * same column button so labels can never drift out of alignment with bars.
 */
function DailyBarChart({
  title,
  subtitle,
  legendLabel,
  detailLabel,
  emptyMessage,
  points,
  selectedDate,
  onSelectDate,
  totalValue,
  barClassName,
  dotClassName,
  valueTextClassName,
  detailTextClassName,
  axisAriaLabel,
}: DailyBarChartProps) {
  const maxValue = useMemo(
    () => points.reduce((max, point) => Math.max(max, point.value), 0),
    [points]
  );

  const axisMax = useMemo(() => getNiceAxisMax(maxValue), [maxValue]);

  const ticks = useMemo(
    () => [axisMax, axisMax * 0.75, axisMax * 0.5, axisMax * 0.25, 0],
    [axisMax]
  );

  const activePoint =
    points.find((point) => point.date === selectedDate) ?? null;

  return (
    <section className="glass-surface flex flex-col gap-3 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${dotClassName}`} />
            {legendLabel}
          </span>
          <span className="rounded-md bg-slate-900/5 px-2 py-0.5 font-mono text-[10px] tabular-nums text-slate-600 dark:bg-white/10 dark:text-slate-300">
            Total: {formatCurrency(totalValue)}
          </span>
          <span className="rounded-md bg-slate-900/5 px-2 py-0.5 font-mono text-[10px] tabular-nums text-slate-500 dark:bg-white/10 dark:text-slate-400">
            Range: 0 – {formatAxisTick(axisMax)}
          </span>
        </div>
      </div>

      {points.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {emptyMessage}
        </p>
      ) : (
        <>
          <div className="flex items-start gap-2">
            {/* Scrollable columns: each column owns its bar and its date label */}
            <div className="min-w-0 flex-1 overflow-x-auto pb-1">
              <div className="relative inline-flex min-w-full items-stretch gap-2 px-1 align-top">
                {/* Horizontal dashed gridlines aligned strictly to the h-44 bar slot (below pt-5) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1 top-5 flex h-44 flex-col justify-between"
                >
                  {ticks.map((tick, idx) => (
                    <div
                      key={idx}
                      className={
                        tick === 0
                          ? "w-full border-b border-slate-300/80 dark:border-white/20"
                          : "w-full border-b border-dashed border-slate-200/80 dark:border-white/10"
                      }
                    />
                  ))}
                </div>

                {points.map((point) => {
                  const barPct = Math.max(
                    point.value > 0 ? 4 : 0,
                    (point.value / axisMax) * 100
                  );
                  const isSelected = selectedDate === point.date;

                  return (
                    <button
                      key={point.date}
                      type="button"
                      onClick={() =>
                        onSelectDate(isSelected ? null : point.date)
                      }
                      aria-pressed={isSelected}
                      title={`${point.label} — ${detailLabel}: ${formatCurrency(point.value)}${point.subDetail ? ` (${point.subDetail})` : ""}`}
                      className={`group relative z-10 flex min-w-[76px] shrink-0 grow basis-auto cursor-pointer flex-col items-center rounded-lg px-1 pt-5 pb-1 transition ${
                        isSelected
                          ? "bg-slate-900/8 ring-1 ring-slate-300/60 dark:bg-white/10 dark:ring-white/20"
                          : "hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.05]"
                      }`}
                    >
                      <div className="relative h-44 w-full">
                        {point.value > 0 && (
                          <span
                            style={{ bottom: `calc(${barPct}% + 3px)` }}
                            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-semibold leading-none tabular-nums ${valueTextClassName}`}
                          >
                            {formatCompactCurrency(point.value)}
                          </span>
                        )}
                        <div
                          className={`absolute bottom-0 left-1/2 w-6 -translate-x-1/2 rounded-t-md transition-all duration-300 sm:w-7 ${barClassName}`}
                          style={{ height: `${barPct}%` }}
                        />
                      </div>

                      <span
                        className={`mt-1.5 whitespace-nowrap text-center text-[10px] font-medium ${
                          isSelected
                            ? "font-semibold text-slate-900 dark:text-white"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {point.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right-side Amount Range (Y-axis), aligned with top-5 h-44 */}
            <div
              aria-label={axisAriaLabel}
              className="mt-5 flex h-44 shrink-0 flex-col justify-between border-l border-slate-200/70 pl-2 text-right font-mono text-[10px] font-medium tabular-nums text-slate-500 dark:border-white/10 dark:text-slate-400"
            >
              {ticks.map((tick, idx) => (
                <span key={idx} className="leading-none">
                  {formatAxisTick(tick)}
                </span>
              ))}
            </div>
          </div>

          {activePoint ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/5 px-3 py-1.5 text-xs dark:bg-white/5">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {activePoint.label}
              </span>
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span className={detailTextClassName}>
                  {detailLabel}: {formatCurrency(activePoint.value)}
                </span>
                {activePoint.subDetail && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {activePoint.subDetail}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Tap or click any bar to inspect that day&apos;s total.
            </p>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Responsive dashboard displaying:
 * 1. KPI summary strip
 * 2. Cash-flow flowchart (Salary / Extra / Rapido -> Total Earned -> Paid / Pending / Balance -> Categories)
 * 3. Expense category donut chart
 * 4. Separate Day Spend and optional Rapido Earnings bar charts
 * 5. EMI overview & payoff progress
 * 6. Month-over-month trend chart
 */
export function DashboardView({
  budget,
  monthKeys,
  activeMonthKey,
  showRapido,
  onSelectMonth,
}: DashboardViewProps) {
  const [donutMode, setDonutMode] = useState<"all" | "paid">("all");
  const [hoveredFlowId, setHoveredFlowId] = useState<string | null>(null);
  const [selectedSpendDay, setSelectedSpendDay] = useState<string | null>(null);
  const [selectedRapidoDay, setSelectedRapidoDay] = useState<string | null>(
    null
  );

  const activeMonth = budget.months[activeMonthKey];

  const totals = useMemo(
    () =>
      getMonthTotals(
        activeMonth?.salary ?? 0,
        activeMonth?.extra ?? 0,
        activeMonth?.expenses ?? [],
        activeMonth?.rapidoEarnings ?? [],
        showRapido
      ),
    [activeMonth, showRapido]
  );

  const categories = useMemo(
    () => getExpenseCategoryTotals(activeMonth?.expenses ?? []),
    [activeMonth]
  );

  const dailyFlow = useMemo(
    () =>
      getDailyCashFlow(
        activeMonth?.expenses ?? [],
        activeMonth?.rapidoEarnings ?? [],
        showRapido
      ),
    [activeMonth, showRapido]
  );

  const monthlyTrend = useMemo(
    () => getMonthlyTrend(budget, showRapido),
    [budget, showRapido]
  );

  const emiSummary = useMemo(
    () => getEmiSummary(activeMonth?.expenses ?? []),
    [activeMonth]
  );

  const savingsRate =
    totals.totalCash > 0 ? (totals.balance / totals.totalCash) * 100 : null;

  // Flowchart column nodes (desktop SVG)
  const incomeNodes: FlowNodeItem[] = useMemo(() => {
    const items: FlowNodeItem[] = [
      {
        id: "inc-salary",
        label: "Salary",
        amount: totals.safeSalary,
        color: "#10b981",
        pctBase: totals.totalCash,
      },
      {
        id: "inc-extra",
        label: "Extra",
        amount: totals.safeExtra,
        color: "#14b8a6",
        pctBase: totals.totalCash,
      },
    ];
    if (showRapido || totals.totalRapidoEarned > 0) {
      items.push({
        id: "inc-rapido",
        label: "Rapido",
        amount: showRapido ? totals.totalRapidoEarned : 0,
        color: "#f59e0b",
        pctBase: totals.totalCash,
        sublabel: !showRapido ? "Toggle OFF" : undefined,
      });
    }
    return items;
  }, [totals, showRapido]);

  const outcomeNodes: FlowNodeItem[] = useMemo(
    () => [
      {
        id: "out-paid",
        label: "Paid Expenses",
        amount: totals.paidExpenses,
        color: "#3b82f6",
        pctBase: totals.totalCash,
        sublabel: `${totals.paidCount} paid`,
      },
      {
        id: "out-pending",
        label: "Pending",
        amount: totals.pendingExpenses,
        color: "#f59e0b",
        pctBase: totals.totalCash,
        sublabel: `${totals.pendingCount} pending`,
      },
      {
        id: "out-balance",
        label: totals.balance < 0 ? "Over Budget" : "Balance",
        amount: Math.abs(totals.balance),
        color: totals.balance < 0 ? "#ef4444" : "#10b981",
        pctBase: totals.totalCash,
        sublabel: totals.balance < 0 ? `-${formatCurrency(Math.abs(totals.balance))}` : "Remaining",
      },
    ],
    [totals]
  );

  const flowMax = Math.max(
    totals.totalCash,
    totals.paidExpenses,
    totals.pendingExpenses,
    Math.abs(totals.balance),
    1
  );

  // Donut chart slices
  const donutData = useMemo(() => {
    const items = categories.map((cat) => ({
      ...cat,
      value: donutMode === "paid" ? cat.paidTotal : cat.total,
    }));
    const total = items.reduce((sum, item) => sum + item.value, 0);
    const radius = 64;
    const circumference = 2 * Math.PI * radius;

    const slices = items
      .filter((item) => item.value > 0)
      .reduce<
        Array<
          (typeof items)[number] & {
            fraction: number;
            dash: number;
            offset: number;
          }
        >
      >((acc, item) => {
        const prevFraction = acc.reduce((sum, s) => sum + s.fraction, 0);
        const fraction = total > 0 ? item.value / total : 0;
        const dash = fraction * circumference;
        const offset = -prevFraction * circumference;
        return [
          ...acc,
          {
            ...item,
            fraction,
            dash,
            offset,
          },
        ];
      }, []);

    return { items, total, radius, circumference, slices };
  }, [categories, donutMode]);

  const daySpendPoints = useMemo<DailyBarPoint[]>(
    () =>
      dailyFlow
        .filter((point) => point.spent > 0)
        .map((point) => {
          const pendingForDay =
            Math.round((point.spent - point.paidSpent) * 100) / 100;
          const subDetail =
            pendingForDay > 0
              ? `Paid: ${formatCurrency(point.paidSpent)} · Pending: ${formatCurrency(pendingForDay)}`
              : undefined;
          return {
            date: point.date,
            label: point.label,
            value: point.spent,
            subDetail,
          };
        }),
    [dailyFlow]
  );

  const daySpendTotal = useMemo(
    () =>
      Math.round(
        daySpendPoints.reduce((sum, point) => sum + point.value, 0) * 100
      ) / 100,
    [daySpendPoints]
  );

  const rapidoDailyPoints = useMemo<DailyBarPoint[]>(
    () =>
      dailyFlow
        .filter((point) => point.rapidoEarned > 0)
        .map((point) => ({
          date: point.date,
          label: point.label,
          value: point.rapidoEarned,
        })),
    [dailyFlow]
  );

  const rapidoDailyTotal = useMemo(
    () =>
      Math.round(
        rapidoDailyPoints.reduce((sum, point) => sum + point.value, 0) * 100
      ) / 100,
    [rapidoDailyPoints]
  );

  const maxTrendValue = useMemo(
    () =>
      monthlyTrend.reduce(
        (max, point) =>
          Math.max(max, point.earned, point.paid, Math.abs(point.balance)),
        0
      ),
    [monthlyTrend]
  );

  const trendAxisMax = useMemo(
    () => getNiceAxisMax(maxTrendValue),
    [maxTrendValue]
  );

  const trendTicks = useMemo(
    () => [
      trendAxisMax,
      trendAxisMax * 0.75,
      trendAxisMax * 0.5,
      trendAxisMax * 0.25,
      0,
    ],
    [trendAxisMax]
  );

  const svgFlowHeight = 310;
  const colPositions = (count: number, top = 36, bottom = 274) => {
    if (count <= 1) return [(top + bottom) / 2];
    const step = (bottom - top) / (count - 1);
    return Array.from({ length: count }, (_, idx) => top + idx * step);
  };

  const incomeYs = colPositions(incomeNodes.length, 62, 248);
  const outcomeYs = colPositions(outcomeNodes.length, 58, 252);
  const categoryYs = colPositions(categories.length, 42, 268);
  const hubY = svgFlowHeight / 2;

  return (
    <div className="space-y-4">
      {/* Header + Month Selector */}
      <section className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 sm:text-lg">
            Financial Flowchart &amp; Dashboard
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Visual cash flow and spending breakdown for{" "}
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {formatMonthLabel(activeMonthKey)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="dashboard-month-select"
            className="text-xs font-medium text-slate-500 dark:text-slate-400"
          >
            Month
          </label>
          <select
            id="dashboard-month-select"
            value={activeMonthKey}
            onChange={(e) => {
              setSelectedSpendDay(null);
              setSelectedRapidoDay(null);
              onSelectMonth(e.target.value);
            }}
            className="glass-input rounded-lg px-2.5 py-1.5 text-xs font-medium"
          >
            {monthKeys.map((key) => (
              <option key={key} value={key}>
                {formatMonthLabel(key)} ({key})
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="glass-surface rounded-2xl p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Earned
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300 sm:text-xl">
            {formatCurrency(totals.totalCash)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Salary{totals.safeExtra > 0 ? " + Extra" : ""}
            {showRapido ? " + Rapido" : ""}
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Paid Expenses
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-blue-700 dark:text-blue-300 sm:text-xl">
            {formatCurrency(totals.paidExpenses)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {totals.paidCount} {totals.paidCount === 1 ? "item" : "items"} ·{" "}
            {formatPct(totals.paidExpenses, totals.totalCash)} of earned
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Pending
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300 sm:text-xl">
            {formatCurrency(totals.pendingExpenses)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {totals.pendingCount}{" "}
            {totals.pendingCount === 1 ? "item" : "items"} unpaid
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Balance
          </p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums sm:text-xl ${
              totals.balance < 0
                ? "text-red-600 dark:text-red-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {formatCurrency(totals.balance)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {totals.balance < 0 ? "Over budget" : "Available cash"}
          </p>
        </div>

        <div className="glass-surface col-span-2 rounded-2xl p-3.5 sm:col-span-1 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Savings Rate
          </p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums sm:text-xl ${
              savingsRate === null
                ? "text-slate-500 dark:text-slate-400"
                : savingsRate < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-cyan-700 dark:text-cyan-300"
            }`}
          >
            {savingsRate === null ? "—" : `${savingsRate.toFixed(1)}%`}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Balance ÷ Total Earned
          </p>
        </div>
      </section>

      {/* Cash-Flow Flowchart Diagram */}
      <section className="glass-surface space-y-3 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Cash-Flow Flowchart
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              How income flows into Total Earned, Paid Expenses, Pending, Balance, and categories
            </p>
          </div>
          {hoveredFlowId && (
            <span className="rounded-full bg-slate-900/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">
              Highlighting flow
            </span>
          )}
        </div>

        {/* Desktop Interactive SVG Flowchart (>= md) */}
        <div className="hidden overflow-x-auto md:block">
          <svg
            viewBox={`0 0 920 ${svgFlowHeight}`}
            className="h-auto w-full min-w-[700px]"
            role="img"
            aria-label="Monthly cash-flow flowchart"
          >
            {/* Column headers */}
            <text
              x="90"
              y="20"
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-semibold uppercase tracking-wider dark:fill-slate-500"
            >
              Income Sources
            </text>
            <text
              x="335"
              y="20"
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-semibold uppercase tracking-wider dark:fill-slate-500"
            >
              Total Pool
            </text>
            <text
              x="585"
              y="20"
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-semibold uppercase tracking-wider dark:fill-slate-500"
            >
              Allocation
            </text>
            <text
              x="830"
              y="20"
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-semibold uppercase tracking-wider dark:fill-slate-500"
            >
              Paid Categories
            </text>

            {/* Connectors: Income -> Hub */}
            {incomeNodes.map((node, idx) => {
              const isHighlighted =
                !hoveredFlowId ||
                hoveredFlowId === node.id ||
                hoveredFlowId === "hub-earned";
              return (
                <path
                  key={`link-${node.id}`}
                  d={bezierPath(168, incomeYs[idx], 260, hubY)}
                  fill="none"
                  stroke={node.color}
                  strokeWidth={strokeWidthFor(node.amount, flowMax)}
                  strokeOpacity={isHighlighted ? 0.55 : 0.12}
                  strokeLinecap="round"
                  className="transition-all duration-200"
                />
              );
            })}

            {/* Connectors: Hub -> Outcomes */}
            {outcomeNodes.map((node, idx) => {
              const isHighlighted =
                !hoveredFlowId ||
                hoveredFlowId === node.id ||
                hoveredFlowId === "hub-earned";
              return (
                <path
                  key={`link-${node.id}`}
                  d={bezierPath(410, hubY, 505, outcomeYs[idx])}
                  fill="none"
                  stroke={node.color}
                  strokeWidth={strokeWidthFor(node.amount, flowMax)}
                  strokeOpacity={isHighlighted ? 0.55 : 0.12}
                  strokeLinecap="round"
                  className="transition-all duration-200"
                />
              );
            })}

            {/* Connectors: Paid Expenses -> Categories */}
            {categories.map((cat, idx) => {
              const color = CATEGORY_COLORS[cat.key].stroke;
              const isHighlighted =
                !hoveredFlowId ||
                hoveredFlowId === "out-paid" ||
                hoveredFlowId === `cat-${cat.key}`;
              return (
                <path
                  key={`link-cat-${cat.key}`}
                  d={bezierPath(665, outcomeYs[0], 750, categoryYs[idx])}
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeWidthFor(cat.paidTotal, Math.max(totals.paidExpenses, 1))}
                  strokeOpacity={isHighlighted ? 0.55 : 0.12}
                  strokeLinecap="round"
                  className="transition-all duration-200"
                />
              );
            })}

            {/* Income Nodes */}
            {incomeNodes.map((node, idx) => {
              const y = incomeYs[idx];
              return (
                <g
                  key={node.id}
                  onMouseEnter={() => setHoveredFlowId(node.id)}
                  onMouseLeave={() => setHoveredFlowId(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x="12"
                    y={y - 26}
                    width="156"
                    height="52"
                    rx="12"
                    fill={node.color}
                    fillOpacity="0.14"
                    stroke={node.color}
                    strokeWidth="1.5"
                    strokeOpacity={hoveredFlowId === node.id ? "1" : "0.55"}
                  />
                  <text
                    x="26"
                    y={y - 6}
                    className="fill-slate-600 text-[11px] font-medium dark:fill-slate-300"
                  >
                    {node.label}
                  </text>
                  <text
                    x="26"
                    y={y + 13}
                    className="fill-slate-900 text-[13px] font-bold tabular-nums dark:fill-white"
                  >
                    {formatCurrency(node.amount)}
                  </text>
                  <text
                    x="154"
                    y={y - 6}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-medium dark:fill-slate-400"
                  >
                    {node.sublabel ?? formatPct(node.amount, node.pctBase)}
                  </text>
                </g>
              );
            })}

            {/* Center Hub Node: Total Earned */}
            <g
              onMouseEnter={() => setHoveredFlowId("hub-earned")}
              onMouseLeave={() => setHoveredFlowId(null)}
              className="cursor-pointer"
            >
              <rect
                x="260"
                y={hubY - 40}
                width="150"
                height="80"
                rx="16"
                fill="#10b981"
                fillOpacity="0.2"
                stroke="#10b981"
                strokeWidth="2"
              />
              <text
                x="335"
                y={hubY - 12}
                textAnchor="middle"
                className="fill-emerald-700 text-[11px] font-semibold uppercase tracking-wide dark:fill-emerald-300"
              >
                Total Earned
              </text>
              <text
                x="335"
                y={hubY + 13}
                textAnchor="middle"
                className="fill-slate-900 text-[17px] font-bold tabular-nums dark:fill-white"
              >
                {formatCurrency(totals.totalCash)}
              </text>
              <text
                x="335"
                y={hubY + 29}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] dark:fill-slate-400"
              >
                100% pool
              </text>
            </g>

            {/* Outcome Nodes */}
            {outcomeNodes.map((node, idx) => {
              const y = outcomeYs[idx];
              return (
                <g
                  key={node.id}
                  onMouseEnter={() => setHoveredFlowId(node.id)}
                  onMouseLeave={() => setHoveredFlowId(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x="505"
                    y={y - 26}
                    width="160"
                    height="52"
                    rx="12"
                    fill={node.color}
                    fillOpacity="0.14"
                    stroke={node.color}
                    strokeWidth="1.5"
                    strokeOpacity={hoveredFlowId === node.id ? "1" : "0.55"}
                  />
                  <text
                    x="519"
                    y={y - 6}
                    className="fill-slate-600 text-[11px] font-medium dark:fill-slate-300"
                  >
                    {node.label}
                  </text>
                  <text
                    x="519"
                    y={y + 13}
                    className="fill-slate-900 text-[13px] font-bold tabular-nums dark:fill-white"
                  >
                    {node.id === "out-balance" && totals.balance < 0
                      ? node.sublabel
                      : formatCurrency(node.amount)}
                  </text>
                  <text
                    x="651"
                    y={y - 6}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-medium dark:fill-slate-400"
                  >
                    {formatPct(node.amount, node.pctBase)}
                  </text>
                </g>
              );
            })}

            {/* Category Nodes */}
            {categories.map((cat, idx) => {
              const y = categoryYs[idx];
              const color = CATEGORY_COLORS[cat.key].stroke;
              return (
                <g
                  key={`cat-${cat.key}`}
                  onMouseEnter={() => setHoveredFlowId(`cat-${cat.key}`)}
                  onMouseLeave={() => setHoveredFlowId(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x="750"
                    y={y - 19}
                    width="158"
                    height="38"
                    rx="10"
                    fill={color}
                    fillOpacity="0.14"
                    stroke={color}
                    strokeWidth="1.5"
                    strokeOpacity={
                      hoveredFlowId === `cat-${cat.key}` ? "1" : "0.55"
                    }
                  />
                  <text
                    x="764"
                    y={y - 2}
                    className="fill-slate-600 text-[10px] font-medium dark:fill-slate-300"
                  >
                    {cat.label}
                  </text>
                  <text
                    x="764"
                    y={y + 12}
                    className="fill-slate-900 text-[12px] font-bold tabular-nums dark:fill-white"
                  >
                    {formatCurrency(cat.paidTotal)}
                  </text>
                  <text
                    x="895"
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-medium dark:fill-slate-400"
                  >
                    {formatPct(cat.paidTotal, totals.paidExpenses)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Mobile Vertical Flowchart (< md) */}
        <div className="space-y-2 md:hidden">
          <div className="grid grid-cols-2 gap-2">
            {incomeNodes.map((node) => (
              <div
                key={node.id}
                className="glass-subsurface rounded-xl px-3 py-2"
                style={{ borderLeft: `3px solid ${node.color}` }}
              >
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {node.label}
                </p>
                <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(node.amount)}
                </p>
              </div>
            ))}
          </div>

          <div className="flex justify-center text-slate-400" aria-hidden="true">
            <span className="text-base leading-none">↓</span>
          </div>

          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Total Earned
            </p>
            <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {formatCurrency(totals.totalCash)}
            </p>
          </div>

          <div className="flex justify-center text-slate-400" aria-hidden="true">
            <span className="text-base leading-none">↓</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {outcomeNodes.map((node) => (
              <div
                key={node.id}
                className="glass-subsurface rounded-xl px-2.5 py-2 text-center"
                style={{ borderTop: `3px solid ${node.color}` }}
              >
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {node.label}
                </p>
                <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {node.id === "out-balance" && totals.balance < 0
                    ? node.sublabel
                    : formatCurrency(node.amount)}
                </p>
              </div>
            ))}
          </div>

          <div className="flex justify-center text-slate-400" aria-hidden="true">
            <span className="text-base leading-none">↓ Paid split</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {categories.map((cat) => (
              <div
                key={cat.key}
                className={`rounded-xl border px-3 py-2 ${CATEGORY_COLORS[cat.key].bg}`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className={`font-semibold ${CATEGORY_COLORS[cat.key].text}`}>
                    {cat.label}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatPct(cat.paidTotal, totals.paidExpenses)}
                  </span>
                </div>
                <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(cat.paidTotal)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Category Donut Chart */}
      <section className="glass-surface flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Expense Categories
          </h3>
          <div className="flex items-center rounded-lg bg-slate-900/5 p-0.5 text-[11px] font-medium dark:bg-white/10">
            <button
              type="button"
              onClick={() => setDonutMode("all")}
              className={`rounded-md px-2 py-0.5 transition ${
                donutMode === "all"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setDonutMode("paid")}
              className={`rounded-md px-2 py-0.5 transition ${
                donutMode === "paid"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Paid Only
            </button>
          </div>
        </div>

        {donutData.total === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No {donutMode === "paid" ? "paid " : ""}expenses recorded for this
            month yet.
          </p>
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-start sm:gap-10">
            <svg
              width="168"
              height="168"
              viewBox="0 0 168 168"
              className="shrink-0"
              role="img"
              aria-label="Expense category donut chart"
            >
              <circle
                cx="84"
                cy="84"
                r={donutData.radius}
                fill="none"
                className="stroke-slate-200/70 dark:stroke-white/10"
                strokeWidth="22"
              />
              {donutData.slices.map((slice) => (
                <circle
                  key={slice.key}
                  cx="84"
                  cy="84"
                  r={donutData.radius}
                  fill="none"
                  stroke={CATEGORY_COLORS[slice.key].stroke}
                  strokeWidth="22"
                  strokeDasharray={`${slice.dash} ${donutData.circumference}`}
                  strokeDashoffset={slice.offset}
                  transform="rotate(-90 84 84)"
                  className="transition-all duration-300"
                >
                  <title>
                    {slice.label}: {formatCurrency(slice.value)} (
                    {formatPct(slice.value, donutData.total)})
                  </title>
                </circle>
              ))}
              <text
                x="84"
                y="79"
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-medium uppercase tracking-wider dark:fill-slate-400"
              >
                {donutMode === "paid" ? "Paid" : "Total"}
              </text>
              <text
                x="84"
                y="97"
                textAnchor="middle"
                className="fill-slate-900 text-[15px] font-bold tabular-nums dark:fill-white"
              >
                {formatCurrency(donutData.total)}
              </text>
            </svg>

            <ul className="w-full space-y-2.5 text-xs sm:max-w-lg">
              {donutData.items.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${CATEGORY_COLORS[item.key].dot}`}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {item.label}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      ({item.count})
                    </span>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatCurrency(item.value)}
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {formatPct(item.value, donutData.total)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Daily Activity: segregated into Day Spend and Rapido Earnings charts */}
      <div className="space-y-4">
        <DailyBarChart
          title="Day Spend"
          subtitle={
            daySpendPoints.length === 0
              ? "Daily spending by date"
              : `Daily spending across ${daySpendPoints.length} ${daySpendPoints.length === 1 ? "day" : "days"}`
          }
          legendLabel="Spent"
          detailLabel="Spent"
          emptyMessage="Add expenses with amounts to see daily spending bars."
          points={daySpendPoints}
          selectedDate={selectedSpendDay}
          onSelectDate={setSelectedSpendDay}
          totalValue={daySpendTotal}
          barClassName="bg-blue-500/90 group-hover:bg-blue-500"
          dotClassName="bg-blue-500"
          valueTextClassName="text-blue-700 dark:text-blue-300"
          detailTextClassName="text-blue-700 dark:text-blue-300"
          axisAriaLabel="Daily spending range axis"
        />

        {showRapido && (
          <DailyBarChart
            title="Rapido Earnings"
            subtitle={
              rapidoDailyPoints.length === 0
                ? "Daily Rapido earnings by date"
                : `Daily Rapido earnings across ${rapidoDailyPoints.length} ${rapidoDailyPoints.length === 1 ? "day" : "days"}`
            }
            legendLabel="Rapido"
            detailLabel="Rapido"
            emptyMessage="Add Rapido entries to see daily earning bars."
            points={rapidoDailyPoints}
            selectedDate={selectedRapidoDay}
            onSelectDate={setSelectedRapidoDay}
            totalValue={rapidoDailyTotal}
            barClassName="bg-amber-400/90 group-hover:bg-amber-400"
            dotClassName="bg-amber-400"
            valueTextClassName="text-amber-700 dark:text-amber-300"
            detailTextClassName="text-amber-700 dark:text-amber-300"
            axisAriaLabel="Daily Rapido earnings range axis"
          />
        )}
      </div>

      {/* EMI Overview & Payoff Progress */}
      <section className="glass-surface space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              EMI Overview &amp; Payoff Progress
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active installment commitments for{" "}
              {formatMonthLabel(activeMonthKey)}
            </p>
          </div>
          {emiSummary.count > 0 && (
            <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-indigo-700 ring-1 ring-indigo-400/30 dark:bg-indigo-400/15 dark:text-indigo-300 dark:ring-indigo-300/25">
              {emiSummary.overallProgressPct.toFixed(1)}% paid overall
            </span>
          )}
        </div>

        {emiSummary.count === 0 ? (
          <p className="glass-subsurface rounded-xl py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No EMI-tracked expenses in this month. Enable{" "}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Track EMI (optional)
            </span>{" "}
            on an expense in Tracker to see payoff progress here.
          </p>
        ) : (
          <>
            {/* EMI Mini KPI Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="glass-subsurface rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Active EMIs
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {emiSummary.count}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {emiSummary.paidThisMonthCount} paid ·{" "}
                  {emiSummary.pendingThisMonthCount} pending
                </p>
              </div>

              <div className="glass-subsurface rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Monthly EMI
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {formatCurrency(emiSummary.monthlyEmiTotal)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {formatPct(emiSummary.monthlyEmiTotal, totals.totalCash)} of
                  earned
                </p>
              </div>

              <div className="glass-subsurface rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Paid So Far
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(emiSummary.totalPaidAmount)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  of {formatCurrency(emiSummary.totalContractAmount)} total
                </p>
              </div>

              <div className="glass-subsurface rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Remaining
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300">
                  {formatCurrency(emiSummary.totalRemainingAmount)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {emiSummary.completedCount} of {emiSummary.count} completed
                </p>
              </div>
            </div>

            {/* Overall Payoff Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="text-slate-600 dark:text-slate-300">
                  Overall EMI Payoff
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatCurrency(emiSummary.totalPaidAmount)} /{" "}
                  {formatCurrency(emiSummary.totalContractAmount)}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${emiSummary.overallProgressPct}%` }}
                />
              </div>
            </div>

            {/* Per-EMI Progress Cards */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {emiSummary.items.map((item) => (
                <div
                  key={item.id}
                  className="glass-subsurface space-y-2.5 rounded-xl p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatCurrency(item.monthlyAmount)} / month ·{" "}
                        {item.isCompleted
                          ? "All installments paid"
                          : `${item.remainingMonths} ${item.remainingMonths === 1 ? "month" : "months"} left`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          item.isPaidThisMonth
                            ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                        }`}
                      >
                        {item.isPaidThisMonth ? "Paid" : "Pending"}
                      </span>
                      <span className="rounded-full bg-slate-900/5 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-700 dark:bg-white/10 dark:text-slate-200">
                        {item.monthsPaid}/{item.totalMonths}
                      </span>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        item.isCompleted
                          ? "bg-emerald-500"
                          : "bg-indigo-500"
                      }`}
                      style={{ width: `${item.progressPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Paid: {formatCurrency(item.paidAmount)} (
                      {item.progressPct.toFixed(0)}%)
                    </span>
                    <span
                      className={
                        item.isCompleted
                          ? "font-semibold text-emerald-600 dark:text-emerald-400"
                          : "text-amber-700 dark:text-amber-300"
                      }
                    >
                      {item.isCompleted
                        ? "Completed"
                        : `Remaining: ${formatCurrency(item.remainingAmount)}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Month-over-Month Trend Chart */}
      <section className="glass-surface space-y-3 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Month-over-Month Trend
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {monthlyTrend.length === 1
                ? "Add more months to compare progress over time"
                : `Comparing ${monthlyTrend.length} months stored in budget.json`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Salary
            </span>
            {showRapido && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
                Rapido
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />
              Extra
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
              Paid
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-cyan-500" />
              Balance
            </span>
            <span className="rounded-md bg-slate-900/5 px-2 py-0.5 font-mono text-[10px] tabular-nums text-slate-500 dark:bg-white/10 dark:text-slate-400">
              Range: 0 – {formatAxisTick(trendAxisMax)}
            </span>
          </div>
        </div>

        <div className="flex items-stretch gap-2">
          {/* Scrollable chart area with horizontal gridlines */}
          <div className="min-w-0 flex-1 overflow-x-auto pb-1">
            <div
              className="relative px-1"
              style={{
                minWidth: `${Math.max(monthlyTrend.length * 168, 220)}px`,
              }}
            >
              {/* Plot area (bars + horizontal dashed gridlines aligned with right-side range) */}
              <div className="relative h-56">
                {/* Gridlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                >
                  {trendTicks.map((tick, idx) => (
                    <div
                      key={idx}
                      className={
                        tick === 0
                          ? "w-full border-b border-slate-300/80 dark:border-white/20"
                          : "w-full border-b border-dashed border-slate-200/80 dark:border-white/10"
                      }
                    />
                  ))}
                </div>

                {/* Month columns */}
                <div className="relative z-10 flex h-full items-stretch gap-3 px-1">
                  {monthlyTrend.map((point) => {
                    const isCurrent = point.monthKey === activeMonthKey;
                    const earnedPct = Math.max(
                      point.earned > 0 ? 4 : 0,
                      (point.earned / trendAxisMax) * 100
                    );
                    const earnedSegments = [
                      {
                        key: "salary",
                        label: "Salary",
                        value: point.salary,
                        barClass: "bg-emerald-500/95",
                        textClass: "text-white/95",
                      },
                      {
                        key: "rapido",
                        label: "Rapido",
                        value: point.rapido,
                        barClass: "bg-amber-400/95",
                        textClass: "text-slate-950/90",
                      },
                      {
                        key: "extra",
                        label: "Extra",
                        value: point.extra,
                        barClass: "bg-teal-500/95",
                        textClass: "text-white/95",
                      },
                    ].filter((seg) => seg.value > 0);

                    const paidPct = Math.max(
                      point.paid > 0 ? 4 : 0,
                      (point.paid / trendAxisMax) * 100
                    );
                    const balancePct = Math.max(
                      Math.abs(point.balance) > 0 ? 4 : 0,
                      (Math.abs(point.balance) / trendAxisMax) * 100
                    );

                    const earnedTooltip = `Earned: ${formatCurrency(point.earned)} (Salary: ${formatCurrency(point.salary)}${showRapido ? `, Rapido: ${formatCurrency(point.rapido)}` : ""}, Extra: ${formatCurrency(point.extra)})`;

                    return (
                      <button
                        key={point.monthKey}
                        type="button"
                        onClick={() => {
                          setSelectedSpendDay(null);
                          setSelectedRapidoDay(null);
                          onSelectMonth(point.monthKey);
                        }}
                        title={`${point.label} — ${earnedTooltip}, Paid: ${formatCurrency(point.paid)}, Balance: ${formatCurrency(point.balance)}`}
                        className={`flex h-full flex-1 flex-col justify-end rounded-t-xl px-2 transition ${
                          isCurrent
                            ? "bg-slate-900/[0.04] ring-1 ring-slate-300/40 dark:bg-white/[0.06] dark:ring-white/15"
                            : "hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="flex h-full items-end justify-center gap-2">
                          {/* Stacked Earned bar: Total first on top, then Salary / Rapido / Extra segments */}
                          <div className="flex h-full flex-1 flex-col items-center justify-end">
                            <span className="mb-1 whitespace-nowrap font-mono text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                              {formatCompactCurrency(point.earned)}
                            </span>
                            <div
                              className="flex w-full max-w-[56px] flex-col-reverse overflow-hidden rounded-t-md transition-all duration-300"
                              style={{ height: `${earnedPct}%` }}
                            >
                              {earnedSegments.map((seg) => {
                                const sharePct =
                                  point.earned > 0
                                    ? (seg.value / point.earned) * 100
                                    : 0;
                                const heightInAxisPct =
                                  (seg.value / trendAxisMax) * 100;
                                return (
                                  <div
                                    key={seg.key}
                                    title={`${seg.label}: ${formatCurrency(seg.value)}`}
                                    style={{ height: `${sharePct}%` }}
                                    className={`flex w-full items-center justify-center overflow-hidden ${seg.barClass}`}
                                  >
                                    {heightInAxisPct >= 10 && (
                                      <span
                                        className={`select-none truncate px-0.5 text-[9px] font-semibold leading-none ${seg.textClass}`}
                                      >
                                        {seg.label}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Paid bar */}
                          <div className="flex h-full flex-1 flex-col items-center justify-end">
                            <span className="mb-1 whitespace-nowrap font-mono text-[10px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                              {formatCompactCurrency(point.paid)}
                            </span>
                            <div
                              className="relative flex w-full max-w-[56px] items-end justify-center overflow-hidden rounded-t-md bg-blue-500/90 transition-all duration-300"
                              style={{ height: `${paidPct}%` }}
                            >
                              {paidPct >= 18 && (
                                <span className="mb-1.5 select-none text-[10px] font-semibold leading-none text-white/95">
                                  Paid
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Balance bar */}
                          <div className="flex h-full flex-1 flex-col items-center justify-end">
                            <span
                              className={`mb-1 whitespace-nowrap font-mono text-[10px] font-semibold tabular-nums ${
                                point.balance < 0
                                  ? "text-red-600 dark:text-red-400"
                                  : "text-cyan-700 dark:text-cyan-300"
                              }`}
                            >
                              {formatCompactCurrency(point.balance)}
                            </span>
                            <div
                              className={`relative flex w-full max-w-[56px] items-end justify-center overflow-hidden rounded-t-md transition-all duration-300 ${
                                point.balance < 0
                                  ? "bg-red-500/90"
                                  : "bg-cyan-500/90"
                              }`}
                              style={{ height: `${balancePct}%` }}
                            >
                              {balancePct >= 18 && (
                                <span className="mb-1.5 select-none text-[10px] font-semibold leading-none text-white/95">
                                  {point.balance < 0 ? "Over" : "Balance"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-bar metric labels + Earned breakdown + Month labels */}
              <div className="mt-1.5 flex gap-3 px-1">
                {monthlyTrend.map((point) => {
                  const isCurrent = point.monthKey === activeMonthKey;
                  return (
                    <div
                      key={`labels-${point.monthKey}`}
                      className="flex flex-1 flex-col items-center gap-1 px-2"
                    >
                      <div className="flex w-full justify-center gap-2 text-[10px] font-medium">
                        <span className="flex-1 text-center text-emerald-700 dark:text-emerald-300">
                          Earned
                        </span>
                        <span className="flex-1 text-center text-blue-700 dark:text-blue-300">
                          Paid
                        </span>
                        <span
                          className={`flex-1 text-center ${
                            point.balance < 0
                              ? "text-red-600 dark:text-red-400"
                              : "text-cyan-700 dark:text-cyan-300"
                          }`}
                        >
                          {point.balance < 0 ? "Over" : "Balance"}
                        </span>
                      </div>
                      <p className="text-center font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {formatCurrency(point.earned)}
                        </span>
                        {" = "}
                        <span>S {formatCompactCurrency(point.salary)}</span>
                        {showRapido && point.rapido > 0 && (
                          <span className="text-amber-700 dark:text-amber-300">
                            {` + R ${formatCompactCurrency(point.rapido)}`}
                          </span>
                        )}
                        {point.extra > 0 && (
                          <span className="text-teal-700 dark:text-teal-300">
                            {` + E ${formatCompactCurrency(point.extra)}`}
                          </span>
                        )}
                      </p>
                      <span
                        className={`whitespace-nowrap text-[11px] font-semibold ${
                          isCurrent
                            ? "text-slate-900 dark:text-white"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {point.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right-side Amount Range (Y-axis) */}
          <div
            aria-label="Amount range axis"
            className="flex h-56 shrink-0 flex-col justify-between border-l border-slate-200/70 pl-2 text-right font-mono text-[10px] font-medium tabular-nums text-slate-500 dark:border-white/10 dark:text-slate-400"
          >
            {trendTicks.map((tick, idx) => (
              <span key={idx} className="leading-none">
                {formatAxisTick(tick)}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
