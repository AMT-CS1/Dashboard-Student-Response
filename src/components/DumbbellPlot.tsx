"use client";

import React, { useState } from "react";

export interface DumbbellItem {
  id: string;
  label: string;
  sublabel?: string;
  valueA: number | null;
  valueB: number | null;
  metaA?: string;
  metaB?: string;
  highlighted?: boolean;
}

interface DumbbellPlotProps {
  items: DumbbellItem[];
  labelA: string;
  labelB: string;
  colorA?: string;
  colorB?: string;
  /** When true, B > A is bad (rose) and B < A is good (emerald). When false, uses neutral indigo/emerald. */
  semanticGap?: boolean;
  unit?: string;
  maxDomain?: number;
  emptyMessage?: string;
}

export function DumbbellPlot({
  items,
  labelA,
  labelB,
  colorA = "#6366f1",
  colorB = "#f43f5e",
  semanticGap = true,
  unit = "%",
  maxDomain,
  emptyMessage = "No data available for current filter.",
}: DumbbellPlotProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!items.length) {
    return (
      <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  const allVals = items.flatMap((d) =>
    [d.valueA, d.valueB].filter((v): v is number => v !== null)
  );
  const rawMax = allVals.length ? Math.max(...allVals) : 100;
  const domainMax = maxDomain ?? Math.min(100, Math.max(40, Math.ceil(rawMax / 10) * 10 + 10));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * domainMax));

  const toPct = (v: number) => Math.max(0, Math.min(100, (v / domainMax) * 100));

  return (
    <div className="space-y-3">
      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: colorA }}
            />
            {labelA}
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: colorB }}
            />
            {labelB}
          </span>
        </div>
        <span className="text-[11px]">
          Delta = {labelB} − {labelA}
        </span>
      </div>

      {/* Rows */}
      <div className="space-y-1.5">
        {items.map((item) => {
          const hasA = item.valueA !== null;
          const hasB = item.valueB !== null;
          const gap =
            hasA && hasB ? Math.round((item.valueB! - item.valueA!) * 10) / 10 : null;
          const leftPct =
            hasA && hasB ? toPct(Math.min(item.valueA!, item.valueB!)) : 0;
          const widthPct =
            hasA && hasB ? Math.abs(toPct(item.valueB!) - toPct(item.valueA!)) : 0;
          const isHovered = hoveredId === item.id;

          let connectorClass = "bg-slate-300 dark:bg-slate-600";
          let badgeClass =
            "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
          if (gap !== null) {
            if (semanticGap) {
              if (gap > 0) {
                connectorClass = "bg-rose-300 dark:bg-rose-500/50";
                badgeClass =
                  "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300";
              } else if (gap < 0) {
                connectorClass = "bg-emerald-300 dark:bg-emerald-500/50";
                badgeClass =
                  "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";
              }
            } else {
              connectorClass = "bg-indigo-300 dark:bg-indigo-500/50";
              badgeClass =
                gap > 0
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : gap < 0
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : badgeClass;
            }
          }

          return (
            <div
              key={item.id}
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`group relative grid grid-cols-[120px_1fr_64px] sm:grid-cols-[148px_1fr_72px] items-center gap-3 px-2 py-1.5 rounded-lg transition-colors ${
                item.highlighted
                  ? "bg-indigo-50/80 dark:bg-indigo-950/40 ring-1 ring-indigo-300 dark:ring-indigo-700"
                  : isHovered
                    ? "bg-slate-50 dark:bg-slate-800/60"
                    : ""
              }`}
            >
              {/* Label */}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {item.label}
                </div>
                {item.sublabel && (
                  <div className="text-[10px] text-slate-400 truncate">
                    {item.sublabel}
                  </div>
                )}
              </div>

              {/* Track */}
              <div className="relative h-6 flex items-center">
                {/* Gridlines */}
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="absolute top-0 bottom-0 border-l border-dashed border-slate-200 dark:border-slate-800 pointer-events-none"
                    style={{ left: `${toPct(t)}%` }}
                  />
                ))}

                {/* Base rail */}
                <div className="w-full h-[2px] bg-slate-100 dark:bg-slate-800 rounded-full" />

                {/* Connecting bar */}
                {hasA && hasB && (
                  <div
                    className={`absolute h-1.5 rounded-full transition-all ${connectorClass}`}
                    style={{
                      left: `${leftPct}%`,
                      width: `${Math.max(widthPct, 0.5)}%`,
                    }}
                  />
                )}

                {/* Dot A */}
                {hasA && (
                  <div
                    className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 shadow-sm transition-transform group-hover:scale-125"
                    style={{
                      left: `${toPct(item.valueA!)}%`,
                      backgroundColor: colorA,
                    }}
                    title={`${labelA}: ${item.valueA}${unit}${item.metaA ? ` (${item.metaA})` : ""}`}
                  />
                )}

                {/* Dot B */}
                {hasB && (
                  <div
                    className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 shadow-sm transition-transform group-hover:scale-125"
                    style={{
                      left: `${toPct(item.valueB!)}%`,
                      backgroundColor: colorB,
                    }}
                    title={`${labelB}: ${item.valueB}${unit}${item.metaB ? ` (${item.metaB})` : ""}`}
                  />
                )}

                {/* Hover floating tooltip */}
                {isHovered && (
                  <div className="absolute -top-9 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-lg pointer-events-none">
                    {labelA}: {hasA ? `${item.valueA}${unit}` : "N/A"}
                    {item.metaA ? ` (${item.metaA})` : ""} • {labelB}:{" "}
                    {hasB ? `${item.valueB}${unit}` : "N/A"}
                    {item.metaB ? ` (${item.metaB})` : ""}
                  </div>
                )}
              </div>

              {/* Delta Badge */}
              <div className="text-right">
                {gap !== null ? (
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold ${badgeClass}`}
                  >
                    {gap > 0 ? `+${gap}` : gap}
                    {unit}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">—</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Axis Ticks */}
      <div className="grid grid-cols-[120px_1fr_64px] sm:grid-cols-[148px_1fr_72px] gap-3 px-2 pt-1">
        <div />
        <div className="relative h-4 text-[10px] font-mono text-slate-400">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2"
              style={{ left: `${toPct(t)}%` }}
            >
              {t}
              {unit}
            </span>
          ))}
        </div>
        <div />
      </div>
    </div>
  );
}
