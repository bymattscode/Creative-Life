"use client";

import React, { useId, useState } from "react";
import { motion } from "framer-motion";
import {
  GOAL_CATEGORY_COLOR_CLASSES,
  type GoalArea,
  type GoalCategoryColor,
} from "@/lib/storage";

export interface RadarAreaDatum {
  area: GoalArea;
  label: string;
  shortLabel: string;
  color: GoalCategoryColor;
  progress: number; // 0..100
  count: number;
}

interface LifeAreasRadarChartProps {
  data: RadarAreaDatum[];
  onSelectArea?: (area: GoalArea) => void;
}

const LEVELS = [0.25, 0.5, 0.75, 1];
const CENTER_X = 205;
const CENTER_Y = 152;
const BASE_RADIUS = 84;
const BASE_LABEL_RADIUS = 114;

function polarToCartesian(
  angleRad: number,
  distance: number
): { x: number; y: number } {
  return {
    x: CENTER_X + Math.cos(angleRad) * distance,
    y: CENTER_Y + Math.sin(angleRad) * distance,
  };
}

export function LifeAreasRadarChart({
  data,
  onSelectArea,
}: LifeAreasRadarChartProps) {
  const gradientId = useId();
  const strokeGradId = useId();
  const [focusedArea, setFocusedArea] = useState<GoalArea | null>(null);

  const count = Math.max(1, data.length);
  const isDense = count >= 7;
  const radius = isDense ? 78 : BASE_RADIUS;
  const labelRadius = isDense ? 108 : BASE_LABEL_RADIUS;

  const angles = data.map(
    (_, idx) => -Math.PI / 2 + (idx * 2 * Math.PI) / count
  );

  const hasAnyProgress = data.some((d) => d.progress > 0);

  const polygonPoints = data
    .map((d, idx) => {
      const ratio = Math.max(0, Math.min(1, d.progress / 100));
      const pt = polarToCartesian(angles[idx], radius * ratio);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(" ");

  const activeDatum =
    focusedArea !== null
      ? (data.find((d) => d.area === focusedArea) ?? null)
      : null;

  return (
    <div className="flex flex-col items-center justify-between h-full">
      <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
            Equilíbrio por área
          </p>
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
            Radar de áreas
          </h2>
        </div>

        <div className="min-h-[26px] flex items-center max-w-full">
          {activeDatum ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] tabular-nums max-w-full">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  GOAL_CATEGORY_COLOR_CLASSES[activeDatum.color]?.dot ??
                  "bg-[var(--accent-lime-fill)]"
                }`}
              />
              <span className="text-[var(--accent-lime-text)] truncate max-w-[140px]">
                {activeDatum.label}:
              </span>
              <span>{activeDatum.progress}%</span>
              <span className="text-[var(--text-secondary)] shrink-0">
                ({activeDatum.count}{" "}
                {activeDatum.count === 1 ? "meta" : "metas"})
              </span>
            </span>
          ) : (
            <span className="text-[11px] text-[var(--text-secondary)]">
              Toque em uma área para filtrar
            </span>
          )}
        </div>
      </div>

      <div className="w-full max-w-[420px] mx-auto px-1">
        <svg
          viewBox="0 0 410 304"
          role="img"
          aria-label={`Gráfico de radar do progresso médio nas ${data.length} áreas da vida`}
          className="w-full h-auto overflow-visible select-none"
        >
          <defs>
            <linearGradient
              id={gradientId}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.4" />
              <stop
                offset="100%"
                stopColor="var(--accent-lime-fill)"
                stopOpacity="0.32"
              />
            </linearGradient>
            <linearGradient
              id={strokeGradId}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="var(--accent-lime-fill)" />
            </linearGradient>
          </defs>

          {/* Concentric N-gon web levels */}
          {LEVELS.map((level) => {
            const pts = angles
              .map((a) => {
                const p = polarToCartesian(a, radius * level);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(" ");
            return (
              <polygon
                key={level}
                points={pts}
                fill="none"
                stroke={
                  level === 1 ? "var(--border-strong)" : "var(--border-glass)"
                }
                strokeWidth={level === 1 ? 1.2 : 1}
              />
            );
          })}

          {/* Radial spokes */}
          {angles.map((a, idx) => {
            const end = polarToCartesian(a, radius);
            return (
              <line
                key={data[idx].area}
                x1={CENTER_X}
                y1={CENTER_Y}
                x2={end.x}
                y2={end.y}
                stroke="var(--border-glass)"
                strokeWidth="1"
              />
            );
          })}

          {/* Single discreet neutral center dot when all areas are 0% */}
          {!hasAnyProgress ? (
            <circle
              cx={CENTER_X}
              cy={CENTER_Y}
              r={2.5}
              fill="var(--text-muted)"
              opacity={0.45}
            />
          ) : (
            <motion.polygon
              initial={false}
              animate={{ points: polygonPoints }}
              transition={{ type: "spring", stiffness: 160, damping: 22 }}
              fill={`url(#${gradientId})`}
              stroke={`url(#${strokeGradId})`}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          )}

          {/* Vertices (> 0% only) & Interactive Outer Axis Labels (dynamic N areas) */}
          {data.map((d, idx) => {
            const ratio = Math.max(0, Math.min(1, d.progress / 100));
            const vertex = polarToCartesian(angles[idx], radius * ratio);
            const labelPos = polarToCartesian(angles[idx], labelRadius);
            const isFocused = focusedArea === d.area;
            const vertexStrokeColor =
              GOAL_CATEGORY_COLOR_CLASSES[d.color]?.stroke ??
              "var(--accent-lime-fill)";

            let textAnchor: "start" | "middle" | "end" = "middle";
            let labelX = labelPos.x;
            if (labelPos.x < CENTER_X - 20) {
              textAnchor = "end";
              labelX = labelPos.x - 4;
            } else if (labelPos.x > CENTER_X + 20) {
              textAnchor = "start";
              labelX = labelPos.x + 4;
            }

            const labelYOffset =
              labelPos.y < CENTER_Y - 56
                ? -6
                : labelPos.y > CENTER_Y + 56
                  ? 11
                  : 2;

            return (
              <g key={d.area}>
                {d.progress > 0 && (
                  <g
                    onMouseEnter={() => setFocusedArea(d.area)}
                    onMouseLeave={() => setFocusedArea(null)}
                    onClick={() => {
                      setFocusedArea(d.area);
                      onSelectArea?.(d.area);
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={vertex.x}
                      cy={vertex.y}
                      r={14}
                      fill="transparent"
                    />
                    {isFocused && (
                      <circle
                        cx={vertex.x}
                        cy={vertex.y}
                        r={9.5}
                        fill="none"
                        stroke="var(--focus-ring)"
                        strokeWidth="1.5"
                      />
                    )}
                    <motion.circle
                      initial={false}
                      animate={{
                        cx: vertex.x,
                        cy: vertex.y,
                        r: isFocused ? 5.5 : 4,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 260,
                        damping: 22,
                      }}
                      fill={vertexStrokeColor}
                      stroke="var(--bg-canvas)"
                      strokeWidth="2"
                    />
                  </g>
                )}

                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`${d.label}: ${d.progress}% (${d.count} ${d.count === 1 ? "meta" : "metas"})`}
                  onMouseEnter={() => setFocusedArea(d.area)}
                  onMouseLeave={() => setFocusedArea(null)}
                  onFocus={() => setFocusedArea(d.area)}
                  onBlur={() => setFocusedArea(null)}
                  onClick={() => {
                    setFocusedArea(d.area);
                    onSelectArea?.(d.area);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectArea?.(d.area);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  <text
                    x={labelX}
                    y={labelPos.y + labelYOffset}
                    textAnchor={textAnchor}
                    className={`font-display ${
                      isDense ? "text-[12px]" : "text-[13px]"
                    } font-semibold transition-colors ${
                      isFocused
                        ? "fill-[var(--accent-lime-text)]"
                        : "fill-[var(--text-primary)]"
                    }`}
                  >
                    {d.shortLabel}
                  </text>
                  <text
                    x={labelX}
                    y={labelPos.y + labelYOffset + 14}
                    textAnchor={textAnchor}
                    className={`${
                      isDense ? "text-[11px]" : "text-[11.5px]"
                    } font-bold tabular-nums ${
                      d.progress > 0
                        ? "fill-[var(--accent-lime-text)]"
                        : "fill-[var(--text-secondary)]"
                    }`}
                  >
                    {d.progress}%
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
