import { sanitizeNoteHtml } from "@/lib/note-format";
import {
  createDemoState,
  createEmptyState,
  DEFAULT_TASK_CATEGORIES,
  SCHEMA_VERSION,
} from "./demo-data";
import type { CreativeLifeRepository } from "./repository";
import {
  DEFAULT_GOAL_CATEGORIES,
  GOAL_CATEGORY_COLOR_CLASSES,
  MODULE_METADATA,
  TASK_TAG_COLOR_CLASSES,
  type AppState,
  type BookItem,
  type BookQuote,
  type BookStatus,
  type CollaborativeAssignee,
  type ContentChecklistItem,
  type ContentFormat,
  type ContentItem,
  type ContentStage,
  type Goal2027,
  type GoalCategoryColor,
  type GoalCategoryItem,
  type GoalHorizon,
  type GoalMilestone,
  type HabitDefinition,
  type HabitIcon,
  type HabitKind,
  type HabitLogMap,
  type ItemActivityEntry,
  type ItemActivityEntryType,
  type ModuleId,
  type NoteChecklistItem,
  type NoteItem,
  type RoutineBlock,
  type SocialPlatform,
  type TaskCategoryItem,
  type TaskChecklistItem,
  type TaskItem,
  type TaskRecurrence,
  type TaskRecurrenceType,
  type TaskTagColor,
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

const VALID_CONTENT_STAGES = new Set<ContentStage>([
  "idea",
  "script",
  "production",
  "scheduled",
  "posted",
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

const VALID_TASK_TAG_COLORS = new Set<TaskTagColor>(
  Object.keys(TASK_TAG_COLOR_CLASSES) as TaskTagColor[]
);

const VALID_RECURRENCE_TYPES = new Set<TaskRecurrenceType>([
  "none",
  "daily",
  "weekdays",
  "weekly",
  "monthly",
]);

const VALID_HABIT_KINDS = new Set<HabitKind>(["boolean", "quantitative"]);

const VALID_HABIT_ICONS = new Set<HabitIcon>([
  "pill",
  "droplets",
  "dumbbell",
  "book",
  "brain",
  "sparkles",
  "flame",
  "moon",
]);

const VALID_BOOK_STATUSES = new Set<BookStatus>(["reading", "finished"]);

const VALID_GOAL_CATEGORY_COLORS = new Set<GoalCategoryColor>(
  Object.keys(GOAL_CATEGORY_COLOR_CLASSES) as GoalCategoryColor[]
);

const VALID_GOAL_HORIZONS = new Set<GoalHorizon>([
  "3m",
  "6m",
  "annual",
  "custom",
]);

const GOOGLE_EVENT_ID_RE = /^[A-Za-z0-9_-]{5,1024}$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_TASKS = 5000;
const MAX_IMPORT_COLLECTION_ITEMS = 1000;
const MAX_ITEM_ASSIGNEES = 20;
const MAX_ITEM_ACTIVITY_ENTRIES = 100;

function isBrowser(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function safeId(raw: unknown, prefix: string, idx: number): string {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.length > 0 && !FORBIDDEN_KEYS.has(trimmed)) {
      return trimmed.slice(0, 128);
    }
  }
  return `${prefix}-${idx}`;
}

function safeString(raw: unknown, fallback = "", maxLen = 10000): string {
  if (typeof raw !== "string") return fallback;
  return raw.slice(0, maxLen);
}

function safeOptionalString(raw: unknown, maxLen = 10000): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : undefined;
}

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;
const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function safeOptionalPublicAvatarUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return undefined;
    if (parsed.username || parsed.password) return undefined;
    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      hostname.startsWith("[") ||
      hostname.includes(":") ||
      IPV4_LITERAL_RE.test(hostname) ||
      !hostname.includes(".")
    ) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function safeOptionalAuthorName(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(CONTROL_CHARS_RE, "").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 80) : undefined;
}

function safeOptionalUserId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(CONTROL_CHARS_RE, "").trim();
  if (!cleaned || FORBIDDEN_KEYS.has(cleaned)) return undefined;
  return cleaned.slice(0, 80);
}

function safeOptionalIsoTimestamp(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return undefined;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  return new Date(parsed).toISOString();
}

function sanitizeAssignees(raw: unknown): CollaborativeAssignee[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const result: CollaborativeAssignee[] = [];

  for (const item of raw) {
    if (result.length >= MAX_ITEM_ASSIGNEES) break;
    if (!isPlainRecord(item)) continue;
    const rawId =
      typeof item.id === "string"
        ? item.id.replace(CONTROL_CHARS_RE, "").trim()
        : "";
    if (!rawId || FORBIDDEN_KEYS.has(rawId)) continue;
    const id = rawId.slice(0, 80);
    if (seen.has(id)) continue;
    const name = safeOptionalAuthorName(item.name);
    if (!name) continue;
    const avatarUrl = safeOptionalPublicAvatarUrl(item.avatarUrl);
    seen.add(id);
    result.push(avatarUrl ? { id, name, avatarUrl } : { id, name });
  }

  return result.length > 0 ? result : undefined;
}

function sanitizeActivityHistory(
  raw: unknown
): ItemActivityEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const parsed: ItemActivityEntry[] = [];
  const seenIds = new Set<string>();

  for (let idx = 0; idx < raw.length; idx += 1) {
    const item = raw[idx];
    if (!isPlainRecord(item)) continue;
    const entryType: ItemActivityEntryType | null =
      item.entryType === "comment"
        ? "comment"
        : item.entryType === "log"
          ? "log"
          : null;
    if (!entryType) continue;

    const createdAt = safeOptionalIsoTimestamp(item.createdAt);
    if (!createdAt) continue;

    const rawMessage =
      typeof item.message === "string"
        ? item.message
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
            .trim()
            .slice(0, 500)
        : "";
    if (!rawMessage) continue;

    const rawActorId =
      typeof item.actorId === "string"
        ? item.actorId.replace(CONTROL_CHARS_RE, "").trim().slice(0, 80)
        : "";
    if (!rawActorId || FORBIDDEN_KEYS.has(rawActorId)) continue;

    const actorName = safeOptionalAuthorName(item.actorName) ?? "Colaborador";
    const actorAvatarUrl = safeOptionalPublicAvatarUrl(item.actorAvatarUrl);
    const id = safeId(item.id, "act", idx).slice(0, 80);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    parsed.push({
      id,
      actorId: rawActorId,
      actorName,
      ...(actorAvatarUrl ? { actorAvatarUrl } : {}),
      entryType,
      message: rawMessage,
      createdAt,
    });
  }

  if (parsed.length === 0) return undefined;
  parsed.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return parsed.slice(0, MAX_ITEM_ACTIVITY_ENTRIES);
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

function migrateContentPlatforms(
  rawPlatforms: unknown,
  rawPlatform: unknown
): SocialPlatform[] {
  const seen = new Set<SocialPlatform>();
  const parsed: SocialPlatform[] = [];

  if (Array.isArray(rawPlatforms)) {
    for (const p of rawPlatforms) {
      if (
        typeof p === "string" &&
        VALID_PLATFORMS.has(p as SocialPlatform) &&
        !seen.has(p as SocialPlatform)
      ) {
        seen.add(p as SocialPlatform);
        parsed.push(p as SocialPlatform);
      }
    }
  }

  if (parsed.length > 0) {
    return parsed;
  }

  return [migrateContentPlatform(rawPlatform)];
}

function migrateContentStage(rawStage: unknown): ContentStage {
  if (
    typeof rawStage === "string" &&
    VALID_CONTENT_STAGES.has(rawStage as ContentStage)
  ) {
    return rawStage as ContentStage;
  }
  return "idea";
}

function migrateTaskRecurrence(raw: unknown): TaskRecurrence {
  if (!isPlainRecord(raw)) {
    return { type: "none" };
  }
  const type: TaskRecurrenceType =
    typeof raw.type === "string" &&
    VALID_RECURRENCE_TYPES.has(raw.type as TaskRecurrenceType)
      ? (raw.type as TaskRecurrenceType)
      : "none";

  const daysOfWeek = Array.isArray(raw.daysOfWeek)
    ? Array.from(
        new Set(
          raw.daysOfWeek.filter(
            (d): d is number =>
              typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6
          )
        )
      )
    : undefined;

  return daysOfWeek && daysOfWeek.length > 0 ? { type, daysOfWeek } : { type };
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

  const migratedContent: ContentItem[] = rawContent.map((entry, idx) => {
    const checklist: ContentChecklistItem[] = Array.isArray(entry.checklist)
      ? entry.checklist.filter(isPlainRecord).map((c, cIdx) => ({
          id: safeId(c.id, `cc-${idx}`, cIdx),
          label: safeString(c.label, "", 500),
          done: Boolean(c.done),
        }))
      : [];

    const platforms = migrateContentPlatforms(entry.platforms, entry.platform);

    return {
      id: safeId(entry.id, "content", idx),
      title: safeString(entry.title, "", 500),
      platform: platforms[0],
      platforms,
      format: migrateContentFormat(entry.format),
      pillar: safeString(entry.pillar, "", 200),
      stage: migrateContentStage(entry.stage),
      scheduledDate: safeOptionalString(entry.scheduledDate, 32),
      hook: safeString(entry.hook, "", 4000),
      script: safeString(entry.script, "", 50000),
      checklist,
      createdAt:
        safeOptionalString(entry.createdAt, 64) ?? fallback.profile.createdAt,
      createdById: safeOptionalUserId(entry.createdById),
      updatedById: safeOptionalUserId(entry.updatedById),
      updatedByName: safeOptionalAuthorName(entry.updatedByName),
      updatedAt: safeOptionalIsoTimestamp(entry.updatedAt),
      assignees: sanitizeAssignees(entry.assignees),
      activityHistory: sanitizeActivityHistory(entry.activityHistory),
    };
  });

  const migratedTaskCategories: TaskCategoryItem[] = (() => {
    const rawCats = Array.isArray(raw.taskCategories)
      ? raw.taskCategories.filter(isPlainRecord)
      : [];
    const seen = new Set<string>();
    const parsed: TaskCategoryItem[] = [];

    for (let idx = 0; idx < rawCats.length; idx += 1) {
      const entry = rawCats[idx];
      const id = safeId(entry.id, "tcat", idx);
      const name = safeString(entry.name, "", 60).trim();
      if (!name || seen.has(id)) continue;
      seen.add(id);
      const color: TaskTagColor =
        typeof entry.color === "string" &&
        VALID_TASK_TAG_COLORS.has(entry.color as TaskTagColor)
          ? (entry.color as TaskTagColor)
          : "slate";
      parsed.push({ id, name, color });
    }

    return parsed.length > 0
      ? parsed
      : DEFAULT_TASK_CATEGORIES.map((c) => ({ ...c }));
  })();

  const migratedTasks: TaskItem[] = (
    Array.isArray(raw.tasks) ? raw.tasks.filter(isPlainRecord) : []
  ).map((entry, idx) => {
    const checklist: TaskChecklistItem[] = Array.isArray(entry.checklist)
      ? entry.checklist.filter(isPlainRecord).map((c, cIdx) => ({
          id: safeId(c.id, `tc-${idx}`, cIdx),
          text: safeString(c.text, "", 500),
          done: Boolean(c.done),
        }))
      : [];

    const rawGoogleEventId =
      typeof entry.googleEventId === "string" ? entry.googleEventId.trim() : "";
    const googleEventId = GOOGLE_EVENT_ID_RE.test(rawGoogleEventId)
      ? rawGoogleEventId
      : undefined;

    return {
      id: safeId(entry.id, "task", idx),
      title: safeString(entry.title, "", 500),
      dateKey: safeString(entry.dateKey, "", 32).trim(),
      time: safeOptionalString(entry.time, 16),
      category:
        safeOptionalString(entry.category, 64) ??
        migratedTaskCategories[0]?.id ??
        "foco",
      completed: Boolean(entry.completed),
      createdAt:
        safeOptionalString(entry.createdAt, 64) ?? fallback.profile.createdAt,
      description: safeOptionalString(entry.description, 4000),
      startDate: safeOptionalString(entry.startDate, 32),
      checklist,
      recurrence: migrateTaskRecurrence(entry.recurrence),
      completedDates: Array.isArray(entry.completedDates)
        ? entry.completedDates
            .filter((d): d is string => typeof d === "string")
            .map((d) => d.trim())
            .filter((d) => d.length > 0 && d.length <= 32)
        : [],
      googleEventId,
      createdById: safeOptionalUserId(entry.createdById),
      updatedById: safeOptionalUserId(entry.updatedById),
      completedById: safeOptionalUserId(entry.completedById),
      updatedByName: safeOptionalAuthorName(entry.updatedByName),
      updatedAt: safeOptionalIsoTimestamp(entry.updatedAt),
      assignees: sanitizeAssignees(entry.assignees),
      activityHistory: sanitizeActivityHistory(entry.activityHistory),
    };
  });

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
  ).map((entry, idx) => {
    const checklist: NoteChecklistItem[] = Array.isArray(entry.checklist)
      ? entry.checklist.filter(isPlainRecord).map((c, cIdx) => ({
          id: safeId(c.id, `nc-${idx}`, cIdx),
          text: safeString(c.text, "", 500),
          checked: Boolean(c.checked),
        }))
      : [];

    const createdAt =
      safeOptionalString(entry.createdAt, 64) ?? fallback.profile.createdAt;
    const updatedAt = safeOptionalString(entry.updatedAt, 64) ?? createdAt;

    return {
      id: safeId(entry.id, "note", idx),
      title: safeString(entry.title, "", 500),
      content: safeString(entry.content, "", 200000),
      contentHtml:
        typeof entry.contentHtml === "string"
          ? sanitizeNoteHtml(entry.contentHtml)
          : undefined,
      pinned: Boolean(entry.pinned),
      tags: Array.isArray(entry.tags)
        ? entry.tags
            .filter((tag): tag is string => typeof tag === "string")
            .map((t) => t.trim().slice(0, 64))
            .filter((t) => t.length > 0)
        : [],
      checklist,
      createdAt,
      updatedAt,
      updatedByName: safeOptionalAuthorName(entry.updatedByName),
    };
  });

  const safeWaterGoal =
    typeof rawProfile?.waterGoalMl === "number" &&
    Number.isFinite(rawProfile.waterGoalMl) &&
    rawProfile.waterGoalMl > 0
      ? Math.max(500, Math.min(8000, Math.round(rawProfile.waterGoalMl)))
      : fallback.profile.waterGoalMl;

  const safeBooksGoal =
    typeof rawProfile?.yearlyBooksGoal === "number" &&
    Number.isFinite(rawProfile.yearlyBooksGoal) &&
    rawProfile.yearlyBooksGoal > 0
      ? Math.max(1, Math.min(500, Math.round(rawProfile.yearlyBooksGoal)))
      : fallback.profile.yearlyBooksGoal;

  const profile: UserProfile = {
    name:
      typeof rawProfile?.name === "string"
        ? rawProfile.name.slice(0, 80)
        : fallback.profile.name,
    waterGoalMl: safeWaterGoal,
    onboardingCompleted: Boolean(rawProfile?.onboardingCompleted),
    enabledModules: migratedModules,
    yearlyBooksGoal: safeBooksGoal,
    createdAt:
      safeOptionalString(rawProfile?.createdAt, 64) ??
      fallback.profile.createdAt,
  };

  const migratedHabits: HabitDefinition[] = Array.isArray(raw.habits)
    ? raw.habits.filter(isPlainRecord).map((entry, idx) => {
        const kind: HabitKind =
          typeof entry.kind === "string" &&
          VALID_HABIT_KINDS.has(entry.kind as HabitKind)
            ? (entry.kind as HabitKind)
            : "boolean";
        const icon: HabitIcon =
          typeof entry.icon === "string" &&
          VALID_HABIT_ICONS.has(entry.icon as HabitIcon)
            ? (entry.icon as HabitIcon)
            : "sparkles";
        const rawTarget =
          typeof entry.dailyTarget === "number" &&
          Number.isFinite(entry.dailyTarget) &&
          entry.dailyTarget > 0
            ? Math.round(entry.dailyTarget)
            : 1;

        return {
          id: safeId(entry.id, "habit", idx),
          name: safeString(entry.name, "Hábito", 120),
          kind,
          unit: safeOptionalString(entry.unit, 32),
          dailyTarget: rawTarget,
          icon,
          isWater: Boolean(entry.isWater),
          hidden: Boolean(entry.hidden),
        };
      })
    : fallback.habits;

  // Preserve user-edited/deleted goalCategories; only seed defaults for legacy/empty states
  const rawGoalCategories = Array.isArray(raw.goalCategories)
    ? raw.goalCategories.filter(isPlainRecord)
    : [];
  const parsedGoalCategories: GoalCategoryItem[] = [];
  const seenGoalCategoryIds = new Set<string>();

  for (const entry of rawGoalCategories) {
    const rawId = typeof entry.id === "string" ? entry.id.trim() : "";
    const rawName = typeof entry.name === "string" ? entry.name.trim() : "";
    if (!rawId || !rawName || FORBIDDEN_KEYS.has(rawId)) continue;
    if (seenGoalCategoryIds.has(rawId)) continue;
    const rawColor =
      typeof entry.color === "string" &&
      VALID_GOAL_CATEGORY_COLORS.has(entry.color as GoalCategoryColor)
        ? (entry.color as GoalCategoryColor)
        : "purple";
    seenGoalCategoryIds.add(rawId);
    parsedGoalCategories.push({
      id: rawId.slice(0, 64),
      name: rawName.slice(0, 40),
      color: rawColor,
      isDefault: Boolean(entry.isDefault),
    });
  }

  const migratedGoalCategories: GoalCategoryItem[] =
    parsedGoalCategories.length > 0
      ? parsedGoalCategories
      : DEFAULT_GOAL_CATEGORIES.map((c) => ({ ...c }));

  const validGoalCategoryIdSet = new Set(
    migratedGoalCategories.map((c) => c.id)
  );
  const fallbackGoalArea = migratedGoalCategories[0]?.id ?? "pessoal";

  const migratedGoals: Goal2027[] = (
    Array.isArray(raw.goals) ? raw.goals.filter(isPlainRecord) : []
  ).map((entry, idx) => {
    const rawArea = typeof entry.area === "string" ? entry.area.trim() : "";
    const safeArea = validGoalCategoryIdSet.has(rawArea)
      ? rawArea
      : fallbackGoalArea;
    const rawProgress =
      typeof entry.progress === "number" && Number.isFinite(entry.progress)
        ? Math.max(0, Math.min(100, Math.round(entry.progress)))
        : 0;
    const rawTargetDate = safeOptionalString(entry.targetDate, 32);
    const rawHorizon =
      typeof entry.horizon === "string" &&
      VALID_GOAL_HORIZONS.has(entry.horizon as GoalHorizon)
        ? (entry.horizon as GoalHorizon)
        : undefined;
    const rawMilestones: GoalMilestone[] = Array.isArray(entry.milestones)
      ? entry.milestones
          .filter(isPlainRecord)
          .map((m, mIdx) => ({
            id: safeId(m.id, `ms-${idx}`, mIdx),
            title: safeString(m.title, "", 500),
            completed: Boolean(m.completed),
          }))
          .filter((m) => m.title.trim().length > 0)
      : [];

    return {
      id: safeId(entry.id, "goal", idx),
      title: safeString(entry.title, "", 500),
      description: safeOptionalString(entry.description, 4000),
      area: safeArea,
      progress: rawProgress,
      targetDate: rawTargetDate,
      horizon: rawHorizon,
      milestones: rawMilestones,
      createdAt:
        safeOptionalString(entry.createdAt, 64) ?? fallback.profile.createdAt,
      updatedByName: safeOptionalAuthorName(entry.updatedByName),
      updatedAt: safeOptionalIsoTimestamp(entry.updatedAt),
    };
  });

  const migratedBooks: BookItem[] = (
    Array.isArray(raw.books) ? raw.books.filter(isPlainRecord) : []
  ).map((entry, idx) => {
    const totalPages =
      typeof entry.totalPages === "number" &&
      Number.isFinite(entry.totalPages) &&
      entry.totalPages >= 1
        ? Math.round(entry.totalPages)
        : 100;
    const currentPage =
      typeof entry.currentPage === "number" &&
      Number.isFinite(entry.currentPage)
        ? Math.max(0, Math.min(totalPages, Math.round(entry.currentPage)))
        : 0;
    const status: BookStatus =
      typeof entry.status === "string" &&
      VALID_BOOK_STATUSES.has(entry.status as BookStatus)
        ? (entry.status as BookStatus)
        : currentPage >= totalPages
          ? "finished"
          : "reading";
    const rating =
      typeof entry.rating === "number" &&
      Number.isFinite(entry.rating) &&
      entry.rating >= 1 &&
      entry.rating <= 5
        ? Math.round(entry.rating)
        : undefined;

    return {
      id: safeId(entry.id, "book", idx),
      title: safeString(entry.title, "", 300),
      author: safeString(entry.author, "", 200),
      totalPages,
      currentPage,
      status,
      rating,
      startedAt: safeOptionalString(entry.startedAt, 32),
      finishedAt: safeOptionalString(entry.finishedAt, 32),
    };
  });

  const migratedRoutineBlocks: RoutineBlock[] = Array.isArray(raw.routineBlocks)
    ? raw.routineBlocks.filter(isPlainRecord).map((entry, idx) => ({
        id: safeId(entry.id, "routine", idx),
        startTime: safeString(entry.startTime, "08:00", 16),
        endTime: safeString(entry.endTime, "09:00", 16),
        title: safeString(entry.title, "", 300),
        category: safeString(entry.category, "foco", 64),
        completedDates: Array.isArray(entry.completedDates)
          ? entry.completedDates
              .filter((d): d is string => typeof d === "string")
              .map((d) => d.trim())
              .filter((d) => d.length > 0 && d.length <= 32)
          : [],
      }))
    : fallback.routineBlocks;

  const migratedQuotes: BookQuote[] = (
    Array.isArray(raw.quotes) ? raw.quotes.filter(isPlainRecord) : []
  ).map((entry, idx) => {
    const page =
      typeof entry.page === "number" &&
      Number.isFinite(entry.page) &&
      entry.page >= 0
        ? Math.round(entry.page)
        : undefined;

    return {
      id: safeId(entry.id, "quote", idx),
      bookId: safeOptionalString(entry.bookId, 128),
      bookTitle: safeString(entry.bookTitle, "", 300),
      text: safeString(entry.text, "", 4000),
      page,
      createdAt:
        safeOptionalString(entry.createdAt, 64) ?? fallback.profile.createdAt,
    };
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    profile,
    taskCategories: migratedTaskCategories,
    tasks: migratedTasks,
    routineBlocks: migratedRoutineBlocks,
    habits: migratedHabits,
    habitLogs: sanitizeHabitLogs(raw.habitLogs),
    goalCategories: migratedGoalCategories,
    goals: migratedGoals,
    books: migratedBooks,
    quotes: migratedQuotes,
    notes: migratedNotes,
    contentItems: migratedContent,
  };
}

export function parseBackupJson(
  rawText: string
): { ok: true; state: AppState } | { ok: false; error: string } {
  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    return {
      ok: false,
      error: "O arquivo selecionado está vazio.",
    };
  }

  const byteSize = new TextEncoder().encode(rawText).length;
  if (byteSize > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: "O arquivo é muito grande (máximo de 5 MB).",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText, (key, value) =>
      FORBIDDEN_KEYS.has(key) ? undefined : value
    );
  } catch {
    return {
      ok: false,
      error: "O arquivo selecionado não é um JSON válido.",
    };
  }

  if (!isValidAppState(parsed)) {
    return {
      ok: false,
      error: "Este arquivo não é um backup válido do Creative Life.",
    };
  }

  // Enforce safe collection size caps against DoS payloads
  if (Array.isArray(parsed.tasks) && parsed.tasks.length > MAX_IMPORT_TASKS) {
    return {
      ok: false,
      error: `O backup excede o limite de ${MAX_IMPORT_TASKS} tarefas.`,
    };
  }

  const cappedCollections: Array<{
    arr: unknown;
    label: string;
  }> = [
    { arr: parsed.habits, label: "hábitos" },
    { arr: parsed.goals, label: "metas" },
    { arr: parsed.books, label: "livros" },
    { arr: parsed.quotes, label: "citações" },
    { arr: parsed.notes, label: "notas" },
    { arr: parsed.contentItems, label: "itens de conteúdo" },
    { arr: parsed.routineBlocks, label: "blocos de rotina" },
    { arr: parsed.taskCategories, label: "etiquetas de tarefas" },
    { arr: parsed.goalCategories, label: "categorias de metas" },
  ];

  for (const col of cappedCollections) {
    if (
      Array.isArray(col.arr) &&
      col.arr.length > MAX_IMPORT_COLLECTION_ITEMS
    ) {
      return {
        ok: false,
        error: `O backup excede o limite de ${MAX_IMPORT_COLLECTION_ITEMS} ${col.label}.`,
      };
    }
  }

  const migrated = migrateState(parsed);

  // Strip googleEventId from imported backup tasks so cross-account imports never trigger stale Google Calendar PATCH 404s
  const sanitizedTasks: TaskItem[] = migrated.tasks.map((task) => ({
    ...task,
    googleEventId: undefined,
  }));

  return {
    ok: true,
    state: {
      ...migrated,
      tasks: sanitizedTasks,
      profile: {
        ...migrated.profile,
        onboardingCompleted: true,
      },
    },
  };
}

export function loadStateForKey(
  namespaceKey: string = DEFAULT_STORAGE_KEY
): AppState | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(namespaceKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw, (key, value) =>
      FORBIDDEN_KEYS.has(key) ? undefined : value
    );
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
    const result = parseBackupJson(rawJson);
    if (!result.ok) {
      throw new Error(result.error);
    }
    saveStateForKey(result.state, this.key);
    return result.state;
  }
}
