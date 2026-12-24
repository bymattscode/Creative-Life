"use client";

import React, { useEffect, useRef } from "react";
import { useTheme, type ThemeMode } from "@/context/ThemeContext";

interface DotNode {
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  energy: number;
}

const DOT_SPACING = 30;
const BASE_RADIUS = 1.18;
const MAX_RADIUS_BOOST = 0.92;
const INFLUENCE_RADIUS = 160;
const MAX_DISPLACEMENT = 16;
const SPRING_STIFFNESS = 0.14;
const SPRING_DAMPING = 0.78;
const ENERGY_LERP = 0.16;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function InteractiveBackground() {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const wakeRef = useRef<(() => void) | null>(null);

  // Keep ref in sync and trigger immediate redraw on theme change
  useEffect(() => {
    themeRef.current = theme;
    wakeRef.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let dots: DotNode[] = [];

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    let rafId: number | null = null;
    let isRunning = false;

    const buildGrid = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cols = Math.ceil(width / DOT_SPACING) + 1;
      const rows = Math.ceil(height / DOT_SPACING) + 1;
      const offsetX = ((width - (cols - 1) * DOT_SPACING) / 2);
      const offsetY = ((height - (rows - 1) * DOT_SPACING) / 2);

      const nextDots: DotNode[] = [];
      for (let r = 0; r < rows; r++) {
        const oy = offsetY + r * DOT_SPACING;
        for (let c = 0; c < cols; c++) {
          const ox = offsetX + c * DOT_SPACING;
          nextDots.push({
            ox,
            oy,
            x: ox,
            y: oy,
            vx: 0,
            vy: 0,
            energy: 0,
          });
        }
      }
      dots = nextDots;
    };

    const drawDotColor = (energy: number, isLight: boolean): string => {
      if (isLight) {
        // Light mode: discreet slate -> deep graphite -> soft purple (#7C3AED)
        if (energy <= 0.01) {
          return "rgba(71, 85, 105, 0.145)";
        }
        if (energy < 0.5) {
          const t = energy / 0.5;
          const r = Math.round(lerp(71, 51, t));
          const g = Math.round(lerp(85, 65, t));
          const b = Math.round(lerp(105, 85, t));
          const a = lerp(0.145, 0.34, t);
          return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
        }
        const t = (energy - 0.5) / 0.5;
        const r = Math.round(lerp(51, 124, t));
        const g = Math.round(lerp(65, 58, t));
        const b = Math.round(lerp(85, 237, t));
        const a = lerp(0.34, 0.5, t);
        return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
      }

      // Dark mode: discreet cool-slate -> deep purple (#7C3AED) -> soft lavender (#A78BFA) core
      if (energy <= 0.01) {
        return "rgba(226, 232, 240, 0.135)";
      }
      if (energy < 0.55) {
        const t = energy / 0.55;
        const r = Math.round(lerp(226, 124, t));
        const g = Math.round(lerp(232, 58, t));
        const b = Math.round(lerp(240, 237, t));
        const a = lerp(0.135, 0.42, t);
        return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
      }
      const t = (energy - 0.55) / 0.45;
      const r = Math.round(lerp(124, 167, t));
      const g = Math.round(lerp(58, 139, t));
      const b = Math.round(lerp(237, 250, t));
      const a = lerp(0.42, 0.58, t);
      return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
    };

    const renderStatic = () => {
      ctx.clearRect(0, 0, width, height);
      const isLight = themeRef.current === "light";
      ctx.fillStyle = isLight
        ? "rgba(71, 85, 105, 0.145)"
        : "rgba(226, 232, 240, 0.135)";
      ctx.beginPath();
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        d.x = d.ox;
        d.y = d.oy;
        d.vx = 0;
        d.vy = 0;
        d.energy = 0;
        ctx.moveTo(d.ox + BASE_RADIUS, d.oy);
        ctx.arc(d.ox, d.oy, BASE_RADIUS, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      isRunning = false;
    };

    const step = () => {
      if (document.hidden || reducedMotion) {
        stopLoop();
        if (reducedMotion) renderStatic();
        return;
      }

      ctx.clearRect(0, 0, width, height);
      const isLight = themeRef.current === "light";
      const baseColor = isLight
        ? "rgba(71, 85, 105, 0.145)"
        : "rgba(226, 232, 240, 0.135)";

      const radiusSq = INFLUENCE_RADIUS * INFLUENCE_RADIUS;
      let maxMotion = 0;
      let maxEnergy = 0;

      // Batch resting dots into a single fast path
      ctx.fillStyle = baseColor;
      ctx.beginPath();

      const activeDots: DotNode[] = [];

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        let tx = d.ox;
        let ty = d.oy;
        let targetEnergy = 0;

        if (pointer.active) {
          const dx = d.ox - pointer.x;
          const dy = d.oy - pointer.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < radiusSq && distSq > 0.001) {
            const dist = Math.sqrt(distSq);
            const proximity = 1 - dist / INFLUENCE_RADIUS;
            const eased = proximity * proximity;
            const push = eased * MAX_DISPLACEMENT;
            const invDist = 1 / dist;
            tx = d.ox + dx * invDist * push;
            ty = d.oy + dy * invDist * push;
            targetEnergy = eased;
          }
        }

        // Elastic spring-damped motion toward target
        const ax = (tx - d.x) * SPRING_STIFFNESS;
        const ay = (ty - d.y) * SPRING_STIFFNESS;
        d.vx = (d.vx + ax) * SPRING_DAMPING;
        d.vy = (d.vy + ay) * SPRING_DAMPING;
        d.x += d.vx;
        d.y += d.vy;
        d.energy += (targetEnergy - d.energy) * ENERGY_LERP;

        const motion =
          Math.abs(d.x - d.ox) +
          Math.abs(d.y - d.oy) +
          Math.abs(d.vx) +
          Math.abs(d.vy);

        if (motion > maxMotion) maxMotion = motion;
        if (d.energy > maxEnergy) maxEnergy = d.energy;

        if (d.energy > 0.012) {
          activeDots.push(d);
        } else {
          ctx.moveTo(d.x + BASE_RADIUS, d.y);
          ctx.arc(d.x, d.y, BASE_RADIUS, 0, Math.PI * 2);
        }
      }

      ctx.fill();

      // Draw illuminated magnetic wave dots individually with smooth color falloff
      for (let i = 0; i < activeDots.length; i++) {
        const d = activeDots[i];
        const r = BASE_RADIUS + d.energy * MAX_RADIUS_BOOST;
        ctx.fillStyle = drawDotColor(d.energy, isLight);
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Auto-sleep when settled to save 100% idle CPU/battery
      if (!pointer.active && maxMotion < 0.04 && maxEnergy < 0.008) {
        renderStatic();
        stopLoop();
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    const wake = () => {
      if (document.hidden) return;
      if (reducedMotion) {
        renderStatic();
        return;
      }
      if (!isRunning) {
        isRunning = true;
        rafId = window.requestAnimationFrame(step);
      }
    };

    wakeRef.current = wake;

    const handleMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      wake();
    };

    const handlePointerRelease = () => {
      pointer.active = false;
      wake();
    };

    const handleResize = () => {
      buildGrid();
      if (reducedMotion || !pointer.active) {
        renderStatic();
      } else {
        wake();
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else if (pointer.active) {
        wake();
      } else {
        renderStatic();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        renderStatic();
      } else {
        wake();
      }
    };

    buildGrid();
    renderStatic();

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerRelease);
    window.addEventListener("blur", handlePointerRelease);
    window.addEventListener("resize", handleResize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotionChange);

    return () => {
      wakeRef.current = null;
      stopLoop();
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handlePointerRelease);
      window.removeEventListener("blur", handlePointerRelease);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none w-full h-full"
    />
  );
}
