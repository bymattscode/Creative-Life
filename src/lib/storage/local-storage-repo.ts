import {
  createDemoState,
  createEmptyState,
  DEFAULT_TASK_CATEGORIES,
  SCHEMA_VERSION,
} from "./demo-data";
import type { CreativeLifeRepository } from "./repository";
import type {
  AppState,
  ContentFormat,
  ContentItem,
  SocialPlatform,
} from "./types";

const STORAGE_KEY = "creative-life:v1";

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

function isBrowser(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

function isValidAppState(candidate: unknown): candidate is Partial<AppState> {
  if (!candidate || typeof candidate !== "object") return false;
  const obj = candidate as Partial<AppState>;
  return (
    typeof obj.schemaVersion === "number" &&
    !!obj.profile &&
    typeof obj.profile.waterGoalMl === "number" &&
    Array.isArray(obj.profile.enabledModules) &&
    Array.isArray(obj.tasks) &&
    Array.isArray(obj.habits) &&
    typeof obj.habitLogs === "object" &&
    Array.isArray(obj.goals) &&
    Array.isArray(obj.books) &&
    Array.isArray(obj.notes) &&
    Array.isArray(obj.contentItems)
  );
}

function migrateContentFormat(rawFormat: unknown): ContentFormat {
  if (rawFormat === "carrossel") return "carousel";
  if (rawFormat === "post") return "single-post";
  if (typeof rawFormat === "string" && VALID_FORMATS.has(rawFormat as ContentFormat)) {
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

function migrateState(raw: Partial<AppState>): AppState {
  const fallback = createEmptyState();
  const rawProfile = raw.profile ?? fallback.profile;
  const rawContent = Array.isArray(raw.contentItems) ? raw.contentItems : [];

  const migratedContent: ContentItem[] = rawContent.map((item) => {
    const legacy = item as unknown as Record<string, unknown>;
    return {
      ...item,
      platform: migrateContentPlatform(legacy.platform),
      format: migrateContentFormat(legacy.format),
      checklist: Array.isArray(item.checklist) ? item.checklist : [],
    };
  });

  const migratedTasks = (Array.isArray(raw.tasks) ? raw.tasks : []).map((t) => ({
    ...t,
    checklist: Array.isArray(t.checklist) ? t.checklist : [],
    recurrence: t.recurrence ?? { type: "none" as const },
    completedDates: Array.isArray(t.completedDates) ? t.completedDates : [],
  }));

  const migratedCategories =
    Array.isArray(raw.taskCategories) && raw.taskCategories.length > 0
      ? raw.taskCategories
      : DEFAULT_TASK_CATEGORIES.map((c) => ({ ...c }));

  let migratedModules = rawProfile.enabledModules.includes("overview")
    ? [...rawProfile.enabledModules]
    : (["overview", ...rawProfile.enabledModules] as AppState["profile"]["enabledModules"]);

  // v1/v2 -> v3 migration: split Leituras & Notas into independent tabs seamlessly
  if (
    (raw.schemaVersion ?? 1) < 3 &&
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

  const migratedNotes = (Array.isArray(raw.notes) ? raw.notes : []).map(
    (n) => ({
      ...n,
      tags: Array.isArray(n.tags) ? n.tags : [],
      checklist: Array.isArray(n.checklist) ? n.checklist : [],
      pinned: Boolean(n.pinned),
      contentHtml: typeof n.contentHtml === "string" ? n.contentHtml : undefined,
    })
  );

  return {
    ...fallback,
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    profile: {
      ...fallback.profile,
      ...rawProfile,
      enabledModules: migratedModules,
    },
    taskCategories: migratedCategories,
    tasks: migratedTasks,
    routineBlocks: Array.isArray(raw.routineBlocks)
      ? raw.routineBlocks
      : fallback.routineBlocks,
    quotes: Array.isArray(raw.quotes) ? raw.quotes : [],
    notes: migratedNotes,
    contentItems: migratedContent,
  };
}

export class LocalStorageRepository implements CreativeLifeRepository {
  private readonly key: string;

  constructor(key: string = STORAGE_KEY) {
    this.key = key;
  }

  async loadState(): Promise<AppState | null> {
    if (!isBrowser()) return null;
    try {
      const raw = window.localStorage.getItem(this.key);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!isValidAppState(parsed)) return null;
      return migrateState(parsed);
    } catch {
      return null;
    }
  }

  async saveState(state: AppState): Promise<void> {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(this.key, JSON.stringify(state));
    } catch {
      // Ignore quota errors cleanly without crashing UI
    }
  }

  async resetState(): Promise<AppState> {
    const empty = createEmptyState();
    if (isBrowser()) {
      try {
        window.localStorage.removeItem(this.key);
      } catch {
        // Ignore storage errors
      }
    }
    return empty;
  }

  async loadDemoState(referenceDate?: Date): Promise<AppState> {
    const demo = createDemoState(referenceDate ?? new Date());
    await this.saveState(demo);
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
    await this.saveState(normalized);
    return normalized;
  }
}
