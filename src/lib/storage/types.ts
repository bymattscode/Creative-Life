export type ModuleId =
  | "overview"
  | "week"
  | "habits"
  | "goals"
  | "reading"
  | "notes"
  | "content";

export interface UserProfile {
  name: string;
  waterGoalMl: number;
  onboardingCompleted: boolean;
  enabledModules: ModuleId[];
  yearlyBooksGoal: number;
  createdAt: string;
}

export type TaskCategory =
  | "foco"
  | "saude"
  | "estudos"
  | "criador"
  | "pessoal";

export type TaskTagColor =
  | "lime"
  | "purple"
  | "emerald"
  | "sky"
  | "amber"
  | "rose"
  | "slate";

export interface TaskCategoryItem {
  id: string;
  name: string;
  color: TaskTagColor;
}

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export type TaskRecurrenceType =
  | "none"
  | "daily"
  | "weekdays"
  | "weekly"
  | "monthly";

export interface TaskRecurrence {
  type: TaskRecurrenceType;
  /** 0 = Dom, 1 = Seg, 2 = Ter, 3 = Qua, 4 = Qui, 5 = Sex, 6 = Sab */
  daysOfWeek?: number[];
}

export interface CollaborativeAssignee {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export type ItemActivityEntryType = "log" | "comment";

export interface ItemActivityEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorAvatarUrl?: string | null;
  entryType: ItemActivityEntryType;
  message: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  dateKey: string; // YYYY-MM-DD (due / primary date) or "" for undated Inbox tasks
  time?: string; // HH:mm
  category: string; // Matches TaskCategoryItem.id
  completed: boolean;
  createdAt: string;
  description?: string;
  startDate?: string; // YYYY-MM-DD
  checklist?: TaskChecklistItem[];
  recurrence?: TaskRecurrence;
  completedDates?: string[]; // Per-date completions for recurring tasks
  googleEventId?: string;
  createdById?: string;
  updatedById?: string;
  completedById?: string;
  updatedByName?: string;
  updatedAt?: string;
  assignees?: CollaborativeAssignee[];
  activityHistory?: ItemActivityEntry[];
}

export interface RoutineBlock {
  id: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title: string;
  category: string;
  completedDates: string[]; // dateKeys where block was completed
}

export type HabitKind = "boolean" | "quantitative";

export type HabitIcon =
  | "pill"
  | "droplets"
  | "dumbbell"
  | "book"
  | "brain"
  | "sparkles"
  | "flame"
  | "moon";

export interface HabitDefinition {
  id: string;
  name: string;
  kind: HabitKind;
  unit?: string;
  dailyTarget: number;
  icon: HabitIcon;
  isWater?: boolean;
  hidden?: boolean;
}

/**
 * Maps YYYY-MM-DD -> { [habitId]: numericValue }
 * Boolean habits use 0 or 1; quantitative habits use ml/pages/minutes/etc.
 */
export type HabitLogMap = Record<string, Record<string, number>>;

export type GoalCategoryColor =
  | "lime"
  | "emerald"
  | "cyan"
  | "sky"
  | "indigo"
  | "purple"
  | "fuchsia"
  | "rose"
  | "red"
  | "orange"
  | "amber"
  | "slate";

export interface GoalCategoryItem {
  id: string;
  name: string;
  color: GoalCategoryColor;
  isDefault?: boolean;
}

export type GoalArea = string;

export type GoalHorizon = "3m" | "6m" | "annual" | "custom";

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface Goal2027 {
  id: string;
  title: string;
  description?: string;
  area: GoalArea;
  progress: number; // 0 to 100
  targetDate?: string; // YYYY-MM-DD
  horizon?: GoalHorizon;
  milestones: GoalMilestone[];
  createdAt: string;
  updatedByName?: string;
  updatedAt?: string;
}

export type BookStatus = "reading" | "finished";

export interface BookItem {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  rating?: number; // 1 to 5
  startedAt?: string; // YYYY-MM-DD
  finishedAt?: string; // YYYY-MM-DD
}

export interface BookQuote {
  id: string;
  bookId?: string;
  bookTitle: string;
  text: string;
  page?: number;
  createdAt: string;
}

export interface NoteChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  contentHtml?: string;
  pinned?: boolean;
  tags: string[];
  checklist: NoteChecklistItem[];
  createdAt: string;
  updatedAt: string;
  updatedByName?: string;
}

export type SocialPlatform =
  | "instagram"
  | "tiktok"
  | "youtube"
  | "linkedin"
  | "x"
  | "threads";

export type ContentStage =
  | "idea"
  | "script"
  | "production"
  | "scheduled"
  | "posted";

export type ContentFormat =
  | "reels"
  | "shorts"
  | "tiktok"
  | "long-video"
  | "carousel"
  | "stories"
  | "single-post"
  | "thread"
  | "article"
  | "live";

export interface ContentChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface ContentItem {
  id: string;
  title: string;
  platform: SocialPlatform;
  platforms?: SocialPlatform[];
  format: ContentFormat;
  pillar: string;
  stage: ContentStage;
  scheduledDate?: string; // YYYY-MM-DD
  hook: string;
  script: string;
  checklist: ContentChecklistItem[];
  createdAt: string;
  createdById?: string;
  updatedById?: string;
  updatedByName?: string;
  updatedAt?: string;
  assignees?: CollaborativeAssignee[];
  activityHistory?: ItemActivityEntry[];
}

const VALID_SOCIAL_PLATFORMS_SET = new Set<SocialPlatform>([
  "instagram",
  "tiktok",
  "youtube",
  "linkedin",
  "x",
  "threads",
]);

export function getContentPlatforms(
  item: Pick<ContentItem, "platform" | "platforms">
): SocialPlatform[] {
  const seen = new Set<SocialPlatform>();
  const result: SocialPlatform[] = [];

  if (Array.isArray(item.platforms)) {
    for (const p of item.platforms) {
      if (VALID_SOCIAL_PLATFORMS_SET.has(p) && !seen.has(p)) {
        seen.add(p);
        result.push(p);
      }
    }
  }

  if (
    result.length === 0 &&
    item.platform &&
    VALID_SOCIAL_PLATFORMS_SET.has(item.platform)
  ) {
    result.push(item.platform);
  }

  return result.length > 0 ? result : ["instagram"];
}

export interface AppState {
  schemaVersion: number;
  profile: UserProfile;
  taskCategories: TaskCategoryItem[];
  tasks: TaskItem[];
  routineBlocks: RoutineBlock[];
  habits: HabitDefinition[];
  habitLogs: HabitLogMap;
  goalCategories: GoalCategoryItem[];
  goals: Goal2027[];
  books: BookItem[];
  quotes: BookQuote[];
  notes: NoteItem[];
  contentItems: ContentItem[];
}

export interface OnboardingPayload {
  name: string;
  waterGoalMl: number;
  enabledModules: ModuleId[];
  habits: HabitDefinition[];
}

export const MODULE_METADATA: Record<
  ModuleId,
  { label: string; shortLabel: string; description: string; locked?: boolean }
> = {
  overview: {
    label: "Início",
    shortLabel: "Início",
    description: "Painel diário com métricas, hidratação, agenda e metas.",
    locked: true,
  },
  week: {
    label: "Agenda",
    shortLabel: "Agenda",
    description:
      "Foco de hoje, próximas entregas, semana, caixa de entrada e calendário mensal.",
  },
  habits: {
    label: "Hábitos",
    shortLabel: "Hábitos",
    description: "Check-in diário, metas pessoais, grade semanal e consistência.",
  },
  goals: {
    label: "Metas",
    shortLabel: "Metas",
    description: "Objetivos por área da vida, progresso e marcos práticos.",
  },
  reading: {
    label: "Leituras",
    shortLabel: "Leituras",
    description: "Estante, meta anual, calculadora de ritmo e citações favoritas.",
  },
  notes: {
    label: "Notas",
    shortLabel: "Notas",
    description: "Caderno de ideias com busca, tags, formatação limpa e checklists.",
  },
  content: {
    label: "Conteúdo para Redes Sociais",
    shortLabel: "Conteúdo",
    description: "Estúdio do criador para Instagram, TikTok, YouTube e mais.",
  },
};

export const DEFAULT_GOAL_CATEGORIES: GoalCategoryItem[] = [
  { id: "saude", name: "Saúde", color: "emerald", isDefault: true },
  {
    id: "estudos",
    name: "Estudos / Carreira",
    color: "sky",
    isDefault: true,
  },
  { id: "financeiro", name: "Financeiro", color: "lime", isDefault: true },
  { id: "pessoal", name: "Pessoal", color: "purple", isDefault: true },
  {
    id: "criador",
    name: "Criador / Projetos",
    color: "amber",
    isDefault: true,
  },
];

export const GOAL_CATEGORY_COLOR_CLASSES: Record<
  GoalCategoryColor,
  { dot: string; badge: string; label: string; stroke: string }
> = {
  lime: {
    dot: "bg-[var(--accent-lime-fill)]",
    badge:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]",
    label: "Lima",
    stroke: "#B8FF00",
  },
  emerald: {
    dot: "bg-emerald-400",
    badge:
      "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    label: "Esmeralda",
    stroke: "#34D399",
  },
  cyan: {
    dot: "bg-cyan-400",
    badge:
      "border-cyan-500/30 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300",
    label: "Turquesa",
    stroke: "#22D3EE",
  },
  sky: {
    dot: "bg-sky-400",
    badge: "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
    label: "Azul",
    stroke: "#38BDF8",
  },
  indigo: {
    dot: "bg-indigo-400",
    badge:
      "border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    label: "Índigo",
    stroke: "#818CF8",
  },
  purple: {
    dot: "bg-[#7C3AED]",
    badge:
      "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]",
    label: "Roxo",
    stroke: "#A78BFA",
  },
  fuchsia: {
    dot: "bg-fuchsia-400",
    badge:
      "border-fuchsia-500/30 bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300",
    label: "Magenta",
    stroke: "#E879F9",
  },
  rose: {
    dot: "bg-rose-400",
    badge: "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    label: "Rosa",
    stroke: "#FB7185",
  },
  red: {
    dot: "bg-red-400",
    badge: "border-red-500/30 bg-red-500/12 text-red-700 dark:text-red-300",
    label: "Vermelho",
    stroke: "#F87171",
  },
  orange: {
    dot: "bg-orange-400",
    badge:
      "border-orange-500/30 bg-orange-500/12 text-orange-700 dark:text-orange-300",
    label: "Laranja",
    stroke: "#FB923C",
  },
  amber: {
    dot: "bg-amber-400",
    badge:
      "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    label: "Âmbar",
    stroke: "#FBBF24",
  },
  slate: {
    dot: "bg-slate-400",
    badge:
      "border-slate-500/30 bg-slate-500/12 text-slate-700 dark:text-slate-300",
    label: "Ardósia",
    stroke: "#94A3B8",
  },
};

export const GOAL_AREA_LABELS: Record<string, string> = {
  saude: "Saúde",
  estudos: "Estudos / Carreira",
  financeiro: "Financeiro",
  pessoal: "Pessoal",
  criador: "Criador / Projetos",
};

export const TASK_CATEGORY_LABELS: Record<string, string> = {
  foco: "Foco",
  saude: "Saúde",
  estudos: "Estudos",
  criador: "Criador",
  pessoal: "Pessoal",
};

export const TASK_TAG_COLOR_CLASSES: Record<
  TaskTagColor,
  { dot: string; badge: string }
> = {
  lime: {
    dot: "bg-[var(--accent-lime-fill)]",
    badge:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]",
  },
  purple: {
    dot: "bg-[#7C3AED]",
    badge:
      "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]",
  },
  emerald: {
    dot: "bg-emerald-400",
    badge:
      "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  sky: {
    dot: "bg-sky-400",
    badge: "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  amber: {
    dot: "bg-amber-400",
    badge:
      "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  rose: {
    dot: "bg-rose-400",
    badge:
      "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300",
  },
  slate: {
    dot: "bg-slate-400",
    badge:
      "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]",
  },
};

export const SOCIAL_PLATFORM_META: Record<
  SocialPlatform,
  { label: string; shortLabel: string }
> = {
  instagram: { label: "Instagram", shortLabel: "Instagram" },
  tiktok: { label: "TikTok", shortLabel: "TikTok" },
  youtube: { label: "YouTube", shortLabel: "YouTube" },
  linkedin: { label: "LinkedIn", shortLabel: "LinkedIn" },
  x: { label: "X (Twitter)", shortLabel: "X" },
  threads: { label: "Threads", shortLabel: "Threads" },
};

export const CONTENT_FORMAT_META: Record<
  ContentFormat,
  { label: string; badgeClass: string }
> = {
  reels: {
    label: "Reels",
    badgeClass:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]",
  },
  shorts: {
    label: "Shorts",
    badgeClass:
      "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300",
  },
  tiktok: {
    label: "TikTok",
    badgeClass:
      "border-cyan-500/30 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300",
  },
  "long-video": {
    label: "Vídeo Longo",
    badgeClass:
      "border-red-500/30 bg-red-500/12 text-red-700 dark:text-red-300",
  },
  carousel: {
    label: "Carrossel",
    badgeClass:
      "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]",
  },
  stories: {
    label: "Stories",
    badgeClass:
      "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  "single-post": {
    label: "Post Único",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  thread: {
    label: "Thread",
    badgeClass:
      "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  article: {
    label: "Artigo / Newsletter",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
  },
  live: {
    label: "Live",
    badgeClass:
      "border-fuchsia-500/30 bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300",
  },
};
