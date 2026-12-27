import { sanitizeNoteHtml } from "@/lib/note-format";
import {
  createDemoState,
  createEmptyState,
  DEFAULT_TASK_CATEGORIES,
  SCHEMA_VERSION,
} from "./demo-data";
import type { CreativeLifeRepository } from "./repository";
import {
  MODULE_METADATA,
  type AppState,
  type BookItem,
  type BookQuote,
  type ContentFormat,
  type ContentItem,
  type Goal2027,
  type HabitDefinition,
  type HabitLogMap,
  type ModuleId,
  type NoteItem,
  type RoutineBlock,
  type SocialPlatform,
  type TaskCategoryItem,
  type TaskItem,
  type UserProfile,
} from "./types";

export const DEFAULT_STORAGE_KEY = "creative-life:v1";

export function getUserStorageKey(userId: string): string {
  return `${DEFAULT_STORAGE_KEY}:user:${userId}`;
}

const VALID_MODULES = new Set<ModuleId>(
  Object.keys(MODULE_METADATA) as ModuleId[]
);

const VALID_PLATFORMS = new Set<SocialPlatform>([
  "instagram",
  "tiktok",
  "youtube",
  "linkedin",
  "x",
  "threads",
]);

const VALID_FORMATS = new Set<ContentFormat>([
  "reels",
  "shorts",
  "tiktok",
  "long-video",
  "carousel",
  "stories",
  "single-post",
  "thread",
  "article",
  "live",
]);

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isBrowser(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function isValidAppState(candidate: unknown): candidate is Partial<AppState> {
  if (!isPlainRecord(candidate)) {
    return false;
  }
  const obj = candidate as Partial<AppState>;
  return (
    typeof obj.schemaVersion === "number" &&
    isPlainRecord(obj.profile) &&
    typeof obj.profile.waterGoalMl === "number" &&
    Array.isArray(obj.profile.enabledModules) &&
    Array.isArray(obj.tasks) &&
    Array.isArray(obj.habits) &&
    isPlainRecord(obj.habitLogs) &&
    Array.isArray(obj.goals) &&
    Array.isArray(obj.books) &&
    Array.isArray(obj.notes) &&
    Array.isArray(obj.contentItems)
  );
}

function migrateContentFormat(rawFormat: unknown): ContentFormat {
  if (rawFormat === "carrossel") return "carousel";
  if (rawFormat === "post") return "single-post";
  if (
    typeof rawFormat === "string" &&
    VALID_FORMATS.has(rawFormat as ContentFormat)
  ) {
    return rawFormat as ContentFormat;
  }
  return "reels";
}

function migrateContentPlatform(rawPlatform: unknown): SocialPlatform {
  if (
    typeof rawPlatform === "string" &&
    VALID_PLATFORMS.has(rawPlatform as SocialPlatform)
  ) {
    return rawPlatform as SocialPlatform;
  }
  return "instagram";
}

function sanitizeHabitLogs(raw: unknown): HabitLogMap {
  if (!isPlainRecord(raw)) return {};
  const safeLogs: HabitLogMap = {};
  for (const [dateKey, dayEntry] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(dateKey) || !isPlainRecord(dayEntry)) continue;
    const safeDay: Record<string, number> = {};
    for (const [habitId, value] of Object.entries(dayEntry)) {
      if (FORBIDDEN_KEYS.has(habitId)) continue;
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
        safeDay[habitId] = value;
      }
    }
    safeLogs[dateKey] = safeDay;
  }
  return safeLogs;
}

export function migrateState(raw: Partial<AppState>): AppState {
  const fallback = createEmptyState();
  const rawProfile = isPlainRecord(raw.profile)
    ? (raw.profile as Partial<UserProfile>)
    : null;

  const rawContent = Array.isArray(raw.contentItems)
    ? raw.contentItems.filter(isPlainRecord)
    : [];

  const migratedContent: ContentItem[] = rawContent.map((entry) => {
    const item = entry as unknown as ContentItem;
    return {
      ...item,
      platform: migrateContentPlatform(entry.platform),
      format: migrateContentFormat(entry.format),
      checklist: Array.isArray(entry.checklist)
        ? entry.checklist.filter(isPlainRecord) as unknown as ContentItem["checklist"]
        : [],
    };
  });

  const migratedTasks: TaskItem[] = (
    Array.isArray(raw.tasks) ? raw.tasks.filter(isPlainRecord) : []
  ).map((entry) => {
    const task = entry as unknown as TaskItem;
    return {
      ...task,
      checklist: Array.isArray(entry.checklist)
        ? (entry.checklist.filter(isPlainRecord) as unknown as NonNullable<
            TaskItem["checklist"]
          >)
        : [],
      recurrence: isPlainRecord(entry.recurrence)
        ? (entry.recurrence as unknown as NonNullable<TaskItem["recurrence"]>)
        : { type: "none" as const },
      completedDates: Array.isArray(entry.completedDates)
        ? entry.completedDates.filter(
            (d): d is string => typeof d === "string"
          )
        : [],
      googleEventId:
        typeof entry.googleEventId === "string" && entry.googleEventId.trim()
          ? entry.googleEventId.trim()
          : undefined,
    };
  });

  const rawCategories = Array.isArray(raw.taskCategories)
    ? (raw.taskCategories.filter(isPlainRecord) as unknown as TaskCategoryItem[])
    : [];
  const migratedCategories: TaskCategoryItem[] =
    rawCategories.length > 0
      ? rawCategories
      : DEFAULT_TASK_CATEGORIES.map((c) => ({ ...c }));

  const baseEnabledModules: ModuleId[] = Array.isArray(
    rawProfile?.enabledModules
  )
    ? rawProfile.enabledModules.filter(
        (m): m is ModuleId =>
          typeof m === "string" && VALID_MODULES.has(m as ModuleId)
      )
    : [...fallback.profile.enabledModules];

  let migratedModules: ModuleId[] = baseEnabledModules.includes("overview")
    ? [...baseEnabledModules]
    : (["overview", ...baseEnabledModules] as ModuleId[]);

  // v1/v2 -> v3 migration: split Leituras & Notas into independent tabs seamlessly
  if (
    (typeof raw.schemaVersion === "number" ? raw.schemaVersion : 1) < 3 &&
    migratedModules.includes("reading") &&
    !migratedModules.includes("notes")
  ) {
    const readingIdx = migratedModules.indexOf("reading");
    migratedModules = [
      ...migratedModules.slice(0, readingIdx + 1),
      "notes",
      ...migratedModules.slice(readingIdx + 1),
    ];
  }

  migratedModules = Array.from(new Set(migratedModules));

  const migratedNotes: NoteItem[] = (
    Array.isArray(raw.notes) ? raw.notes.filter(isPlainRecord) : []
  ).map((entry) => {
    const note = entry as unknown as NoteItem;
    return {
      ...note,
      tags: Array.isArray(entry.tags)
        ? entry.tags.filter((tag): tag is string => typeof tag === "string")
        : [],
      checklist: Array.isArray(entry.checklist)
        ? (entry.checklist.filter(
            isPlainRecord
          ) as unknown as NoteItem["checklist"])
        : [],
      pinned: Boolean(entry.pinned),
      contentHtml:
        typeof entry.contentHtml === "string"
          ? sanitizeNoteHtml(entry.contentHtml)
          : undefined,
    };
  });

  const safeWaterGoal =
    typeof rawProfile?.waterGoalMl === "number" &&
    Number.isFinite(rawProfile.waterGoalMl) &&
    rawProfile.waterGoalMl > 0
      ? rawProfile.waterGoalMl
      : fallback.profile.waterGoalMl;

  const safeBooksGoal =
    typeof rawProfile?.yearlyBooksGoal === "number" &&
    Number.isFinite(rawProfile.yearlyBooksGoal) &&
    rawProfile.yearlyBooksGoal > 0
      ? rawProfile.yearlyBooksGoal
      : fallback.profile.yearlyBooksGoal;

  const profile: UserProfile = {
    name:
      typeof rawProfile?.name === "string"
        ? rawProfile.name
        : fallback.profile.name,
    waterGoalMl: safeWaterGoal,
    onboardingCompleted: Boolean(rawProfile?.onboardingCompleted),
    enabledModules: migratedModules,
    yearlyBooksGoal: safeBooksGoal,
    createdAt:
      typeof rawProfile?.createdAt === "string"
        ? rawProfile.createdAt
        : fallback.profile.createdAt,
  };

  const migratedHabits: HabitDefinition[] = Array.isArray(raw.habits)
    ? (raw.habits.filter(isPlainRecord) as unknown as HabitDefinition[])
    : fallback.habits;

  const migratedGoals: Goal2027[] = Array.isArray(raw.goals)
    ? (raw.goals.filter(isPlainRecord) as unknown as Goal2027[])
    : [];

  const migratedBooks: BookItem[] = Array.isArray(raw.books)
    ? (raw.books.filter(isPlainRecord) as unknown as BookItem[])
    : [];

  const migratedRoutineBlocks: RoutineBlock[] = Array.isArray(raw.routineBlocks)
    ? (raw.routineBlocks.filter(isPlainRecord) as unknown as RoutineBlock[])
    : fallback.routineBlocks;

  const migratedQuotes: BookQuote[] = Array.isArray(raw.quotes)
    ? (raw.quotes.filter(isPlainRecord) as unknown as BookQuote[])
    : [];

  return {
    schemaVersion: SCHEMA_VERSION,
    profile,
    taskCategories: migratedCategories,
    tasks: migratedTasks,
    routineBlocks: migratedRoutineBlocks,
    habits: migratedHabits,
    habitLogs: sanitizeHabitLogs(raw.habitLogs),
    goals: migratedGoals,
    books: migratedBooks,
    quotes: migratedQuotes,
    notes: migratedNotes,
    contentItems: migratedContent,
  };
}

export function loadStateForKey(
  namespaceKey: string = DEFAULT_STORAGE_KEY
): AppState | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(namespaceKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidAppState(parsed)) return null;
    return migrateState(parsed);
  } catch {
    return null;
  }
}

export function saveStateForKey(
  state: AppState,
  namespaceKey: string = DEFAULT_STORAGE_KEY
): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(namespaceKey, JSON.stringify(state));
  } catch {
    // Ignore quota errors cleanly without crashing UI
  }
}

export function clearStateForKey(
  namespaceKey: string = DEFAULT_STORAGE_KEY
): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(namespaceKey);
  } catch {
    // Ignore storage errors
  }
}

export function hasSavedLocalState(
  namespaceKey: string = DEFAULT_STORAGE_KEY
): boolean {
  return loadStateForKey(namespaceKey) !== null;
}

export class LocalStorageRepository implements CreativeLifeRepository {
  private readonly key: string;

  constructor(key: string = DEFAULT_STORAGE_KEY) {
    this.key = key;
  }

  async loadState(): Promise<AppState | null> {
    return loadStateForKey(this.key);
  }

  async saveState(state: AppState): Promise<void> {
    saveStateForKey(state, this.key);
  }

  async resetState(): Promise<AppState> {
    const empty = createEmptyState();
    clearStateForKey(this.key);
    return empty;
  }

  async loadDemoState(referenceDate?: Date): Promise<AppState> {
    const demo = createDemoState(referenceDate ?? new Date());
    saveStateForKey(demo, this.key);
    return demo;
  }

  exportJson(state: AppState): string {
    return JSON.stringify(state, null, 2);
  }

  async importJson(rawJson: string): Promise<AppState> {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isValidAppState(parsed)) {
      throw new Error("Arquivo JSON inválido para o Creative Life.");
    }
    const normalized = migrateState(parsed);
    saveStateForKey(normalized, this.key);
    return normalized;
  }
}
