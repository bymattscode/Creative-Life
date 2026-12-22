"use client";

import React, { useId, useState } from "react";
import { motion } from "framer-motion";
import { GOAL_AREA_LABELS, type GoalArea } from "@/lib/storage";

export interface RadarAreaDatum {
  area: GoalArea;
  shortLabel: string;
  progress: number; // 0..100
  count: number;
}

interface LifeAreasRadarChartProps {
  data: RadarAreaDatum[];
  onSelectArea?: (area: GoalArea) => void;
}

const LEVELS = [0.25, 0.5, 0.75, 1];
const CENTER_X = 210;
const CENTER_Y = 148;
const RADIUS = 88;
const LABEL_RADIUS = 118;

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
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);

  const count = data.length;
  const angles = data.map(
    (_, idx) => -Math.PI / 2 + (idx * 2 * Math.PI) / count
  );

  const hasAnyProgress = data.some((d) => d.progress > 0);

  const polygonPoints = data
    .map((d, idx) => {
      const ratio = Math.max(0, Math.min(1, d.progress / 100));
      const pt = polarToCartesian(angles[idx], RADIUS * ratio);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(" ");

  const activeDatum = focusedIndex !== null ? data[focusedIndex] : null;

  return (
    <div className="flex flex-col items-center justify-between h-full">
      <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
            Equilíbrio por área
          </p>
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
            Radar 2027
          </h2>
        </div>

        <div className="min-h-[26px] flex items-center">
          {activeDatum ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] tabular-nums">
              <span className="text-[var(--accent-lime-text)]">
                {GOAL_AREA_LABELS[activeDatum.area]}:
              </span>
              <span>{activeDatum.progress}%</span>
              <span className="text-[var(--text-secondary)]">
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

      <div className="w-full max-w-[340px] mx-auto">
        <svg
          viewBox="0 0 420 290"
          role="img"
          aria-label="Gráfico de radar do progresso médio nas cinco áreas da vida"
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

          {/* Concentric pentagon web levels */}
          {LEVELS.map((level) => {
            const pts = angles
              .map((a) => {
                const p = polarToCartesian(a, RADIUS * level);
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
            const end = polarToCartesian(a, RADIUS);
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

          {/* When all areas are 0%, render a single discreet neutral center dot (zero stacked dots!) */}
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

          {/* Vertices (> 0% only) & Interactive Outer Axis Labels (all 5 areas) */}
          {data.map((d, idx) => {
            const ratio = Math.max(0, Math.min(1, d.progress / 100));
            const vertex = polarToCartesian(angles[idx], RADIUS * ratio);
            const labelPos = polarToCartesian(angles[idx], LABEL_RADIUS);
            const isFocused = focusedIndex === idx;

            let textAnchor: "start" | "middle" | "end" = "middle";
            let labelX = labelPos.x;
            if (labelPos.x < CENTER_X - 24) {
              textAnchor = "end";
              labelX = labelPos.x - 4;
            } else if (labelPos.x > CENTER_X + 24) {
              textAnchor = "start";
              labelX = labelPos.x + 4;
            }

            const labelYOffset =
              labelPos.y < CENTER_Y - 50
                ? -7
                : labelPos.y > CENTER_Y + 50
                  ? 12
                  : 2;

            return (
              <g key={d.area}>
                {/* Highlighted vertex dot ONLY when area progress > 0 */}
                {d.progress > 0 && (
                  <g
                    onMouseEnter={() => setFocusedIndex(idx)}
                    onMouseLeave={() => setFocusedIndex(null)}
                    onClick={() => {
                      setFocusedIndex(idx);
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
                      fill="var(--accent-lime-fill)"
                      stroke="var(--bg-canvas)"
                      strokeWidth="2"
                    />
                  </g>
                )}

                {/* Always-interactive outer axis label (works smoothly even at 0%) */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`${GOAL_AREA_LABELS[d.area]}: ${d.progress}% (${d.count} metas)`}
                  onMouseEnter={() => setFocusedIndex(idx)}
                  onMouseLeave={() => setFocusedIndex(null)}
                  onFocus={() => setFocusedIndex(idx)}
                  onBlur={() => setFocusedIndex(null)}
                  onClick={() => {
                    setFocusedIndex(idx);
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
                    className={`font-display text-[12px] font-semibold transition-colors ${
                      isFocused
                        ? "fill-[var(--accent-lime-text)]"
                        : "fill-[var(--text-primary)]"
                    }`}
                  >
                    {d.shortLabel}
                  </text>
                  <text
                    x={labelX}
                    y={labelPos.y + labelYOffset + 15}
                    textAnchor={textAnchor}
                    className={`text-[11px] font-bold tabular-nums ${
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
