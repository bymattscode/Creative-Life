import type { HabitDefinition, HabitLogMap, TaskItem } from "./storage/types";

const WEEKDAY_SHORT_PT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const WEEKDAY_FULL_PT = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];
const MONTH_FULL_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
const MONTH_SHORT_PT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDaysToDate(date: Date, delta: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + delta,
    12,
    0,
    0,
    0
  );
}

export function addDays(dateKey: string, delta: number): string {
  return toDateKey(addDaysToDate(parseDateKey(dateKey), delta));
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function getGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

export function formatPtBrDate(date: Date): string {
  const weekday = WEEKDAY_FULL_PT[date.getDay()];
  const day = date.getDate();
  const month = MONTH_FULL_PT[date.getMonth()];
  const year = date.getFullYear();
  return `${weekday}, ${day} de ${month} de ${year}`;
}

export function formatShortPtBrDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${date.getDate()} ${MONTH_SHORT_PT[date.getMonth()]}`;
}

export function formatMonthYearPtBr(year: number, monthIndex: number): string {
  const name = MONTH_FULL_PT[((monthIndex % 12) + 12) % 12];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

export interface WeekDayInfo {
  dateKey: string;
  shortLabel: string;
  dayNumber: number;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
}

/**
 * Returns Monday..Sunday for the week containing referenceDate.
 */
export function getWeekDays(referenceDate: Date): WeekDayInfo[] {
  const todayKey = toDateKey(referenceDate);
  const jsDay = referenceDate.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = addDaysToDate(referenceDate, diffToMonday);

  return WEEKDAY_SHORT_PT.map((shortLabel, idx) => {
    const date = addDaysToDate(monday, idx);
    const dateKey = toDateKey(date);
    return {
      dateKey,
      shortLabel,
      dayNumber: date.getDate(),
      isToday: dateKey === todayKey,
      isPast: dateKey < todayKey,
      isFuture: dateKey > todayKey,
    };
  });
}

export interface MonthCalendarCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

/**
 * Returns a Mon..Sun aligned grid (35 or 42 cells) for the given year & 0-indexed month.
 */
export function getMonthCalendarDays(
  year: number,
  monthIndex: number,
  todayKey: string
): MonthCalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const lastOfMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0, 0);
  const firstJsDay = firstOfMonth.getDay(); // 0 = Sun .. 6 = Sat
  const leadDays = firstJsDay === 0 ? 6 : firstJsDay - 1;
  const totalDaysInMonth = lastOfMonth.getDate();
  const totalCells = leadDays + totalDaysInMonth <= 35 ? 35 : 42;
  const startDate = addDaysToDate(firstOfMonth, -leadDays);

  const cells: MonthCalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = addDaysToDate(startDate, i);
    const dateKey = toDateKey(d);
    cells.push({
      dateKey,
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
      isToday: dateKey === todayKey,
    });
  }
  return cells;
}

/**
 * Evaluates whether a task (single or recurring) occurs on targetDateKey.
 */
export function doesTaskOccurOnDate(
  task: TaskItem,
  targetDateKey: string
): boolean {
  if (!task.dateKey || task.dateKey.trim() === "") {
    return false;
  }

  const rec = task.recurrence;
  if (!rec || rec.type === "none") {
    return task.dateKey === targetDateKey;
  }

  const originKey = task.startDate || task.dateKey;
  if (targetDateKey < originKey) return false;

  const targetDate = parseDateKey(targetDateKey);
  const dayOfWeek = targetDate.getDay(); // 0 = Dom .. 6 = Sab

  switch (rec.type) {
    case "daily":
      return true;
    case "weekdays":
      return dayOfWeek >= 1 && dayOfWeek <= 5;
    case "weekly": {
      if (rec.daysOfWeek && rec.daysOfWeek.length > 0) {
        return rec.daysOfWeek.includes(dayOfWeek);
      }
      return parseDateKey(originKey).getDay() === dayOfWeek;
    }
    case "monthly": {
      const originDay = parseDateKey(originKey).getDate();
      const lastDayOfTargetMonth = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth() + 1,
        0
      ).getDate();
      return targetDate.getDate() === Math.min(originDay, lastDayOfTargetMonth);
    }
    default:
      return task.dateKey === targetDateKey;
  }
}

export function isTaskCompletedOnDate(
  task: TaskItem,
  dateKey: string
): boolean {
  if (task.recurrence && task.recurrence.type !== "none") {
    return Boolean(task.completedDates?.includes(dateKey));
  }
  return task.completed;
}

export interface HeatmapCell {
  dateKey: string;
  formattedDate: string;
  isFuture: boolean;
  isToday: boolean;
}

/**
 * Returns `weekCount` columns (weeks) x 7 rows (Mon..Sun) ending on the current week.
 */
export function getLastWeeksMatrix(
  referenceDate: Date,
  weekCount = 32
): HeatmapCell[][] {
  const safeWeeks = Math.max(1, Math.floor(weekCount));
  const todayKey = toDateKey(referenceDate);
  const jsDay = referenceDate.getDay();
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const currentWeekMonday = addDaysToDate(referenceDate, diffToMonday);
  const startMonday = addDaysToDate(currentWeekMonday, -(safeWeeks - 1) * 7);

  const columns: HeatmapCell[][] = [];
  for (let weekIdx = 0; weekIdx < safeWeeks; weekIdx++) {
    const col: HeatmapCell[] = [];
    for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
      const d = addDaysToDate(startMonday, weekIdx * 7 + dayIdx);
      const dateKey = toDateKey(d);
      col.push({
        dateKey,
        formattedDate: `${d.getDate()} ${MONTH_SHORT_PT[d.getMonth()]} ${d.getFullYear()}`,
        isFuture: dateKey > todayKey,
        isToday: dateKey === todayKey,
      });
    }
    columns.push(col);
  }
  return columns;
}

export interface HeatmapMonthMarker {
  colIndex: number;
  label: string;
}

export interface FullYearHeatmapData {
  weeks: HeatmapCell[][];
  monthMarkers: HeatmapMonthMarker[];
}

/**
 * Returns 53 columns (full 12 months / 365 days) plus non-colliding PT-BR month markers.
 */
export function getFullYearHeatmapData(
  referenceDate: Date
): FullYearHeatmapData {
  const weeks = getLastWeeksMatrix(referenceDate, 53);
  const monthMarkers: HeatmapMonthMarker[] = [];

  let lastMonth = -1;
  let lastPlacedCol = -10;

  weeks.forEach((col, colIndex) => {
    // Check if a new month starts in this column (or use col 0's Monday)
    let detectedMonth = -1;
    if (colIndex === 0) {
      detectedMonth = parseDateKey(col[0].dateKey).getMonth();
    } else {
      for (const cell of col) {
        if (cell.isFuture) continue;
        const d = parseDateKey(cell.dateKey);
        if (d.getDate() === 1) {
          detectedMonth = d.getMonth();
          break;
        }
      }
    }

    if (detectedMonth !== -1 && detectedMonth !== lastMonth) {
      const short = MONTH_SHORT_PT[detectedMonth];
      const label = `${short.charAt(0).toUpperCase()}${short.slice(1)}`;

      if (colIndex <= 50 && colIndex - lastPlacedCol >= 3) {
        monthMarkers.push({ colIndex, label });
        lastPlacedCol = colIndex;
      } else if (
        colIndex <= 50 &&
        monthMarkers.length === 1 &&
        monthMarkers[0].colIndex === 0
      ) {
        // Replace cramped col 0 label with the real month start right next to it
        monthMarkers[0] = { colIndex, label };
        lastPlacedCol = colIndex;
      }
      lastMonth = detectedMonth;
    }
  });

  return { weeks, monthMarkers };
}

/**
 * Returns 16 columns (weeks) x 7 rows (Mon..Sun) ending on the current week.
 */
export function getLast16WeeksMatrix(referenceDate: Date): HeatmapCell[][] {
  return getLastWeeksMatrix(referenceDate, 16);
}

export function isHabitCompleted(
  habit: HabitDefinition,
  rawValue: number | undefined
): boolean {
  const value = rawValue ?? 0;
  if (habit.kind === "boolean") {
    return value >= 1;
  }
  return value >= Math.max(1, habit.dailyTarget);
}

export function computeHabitCompletionRate(
  dateKey: string,
  habits: HabitDefinition[],
  logs: HabitLogMap
): number {
  const active = habits.filter((h) => !h.hidden);
  if (active.length === 0) return 0;
  const dayLog = logs[dateKey] ?? {};
  let completed = 0;
  for (const habit of active) {
    if (isHabitCompleted(habit, dayLog[habit.id])) {
      completed += 1;
    }
  }
  return completed / active.length;
}

export function countCompletedHabits(
  dateKey: string,
  habits: HabitDefinition[],
  logs: HabitLogMap
): number {
  const active = habits.filter((h) => !h.hidden);
  const dayLog = logs[dateKey] ?? {};
  let completed = 0;
  for (const habit of active) {
    if (isHabitCompleted(habit, dayLog[habit.id])) {
      completed += 1;
    }
  }
  return completed;
}

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  average16Weeks: number; // 0..100 integer
  average32Weeks: number; // 0..100 integer
  averageYear: number; // 0..100 integer (365 days)
}

export function computeStreaks(
  habits: HabitDefinition[],
  logs: HabitLogMap,
  referenceDate: Date
): StreakStats {
  const active = habits.filter((h) => !h.hidden);
  if (active.length === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      average16Weeks: 0,
      average32Weeks: 0,
      averageYear: 0,
    };
  }

  const threshold = 0.6;
  const totalDaysYear = 365;
  const totalDays32 = 224; // 32 weeks
  const totalDays16 = 112; // 16 weeks
  const todayKey = toDateKey(referenceDate);

  let sumRatesYear = 0;
  let sumRates32 = 0;
  let sumRates16 = 0;
  let bestStreak = 0;
  let running = 0;

  for (let offset = totalDaysYear - 1; offset >= 0; offset--) {
    const key = toDateKey(addDaysToDate(referenceDate, -offset));
    const rate = computeHabitCompletionRate(key, active, logs);
    sumRatesYear += rate;
    if (offset < totalDays32) {
      sumRates32 += rate;
    }
    if (offset < totalDays16) {
      sumRates16 += rate;
    }

    if (rate >= threshold) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  const todayRate = computeHabitCompletionRate(todayKey, active, logs);
  let currentStreak = 0;
  let cursorOffset = todayRate >= threshold ? 0 : 1;

  while (cursorOffset < 365) {
    const key = toDateKey(addDaysToDate(referenceDate, -cursorOffset));
    const rate = computeHabitCompletionRate(key, active, logs);
    if (rate >= threshold) {
      currentStreak += 1;
      cursorOffset += 1;
    } else {
      break;
    }
  }

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    average16Weeks: Math.round((sumRates16 / totalDays16) * 100),
    average32Weeks: Math.round((sumRates32 / totalDays32) * 100),
    averageYear: Math.round((sumRatesYear / totalDaysYear) * 100),
  };
}
