import { addDaysToDate, toDateKey } from "../date-utils";
import {
  DEFAULT_GOAL_CATEGORIES,
  type AppState,
  type HabitDefinition,
  type HabitLogMap,
  type ModuleId,
  type OnboardingPayload,
  type TaskCategoryItem,
} from "./types";

export const SCHEMA_VERSION = 3;

export const DEFAULT_ENABLED_MODULES: ModuleId[] = [
  "overview",
  "week",
  "habits",
  "goals",
  "reading",
  "notes",
  "content",
];

export const DEFAULT_TASK_CATEGORIES: TaskCategoryItem[] = [
  { id: "foco", name: "Foco", color: "lime" },
  { id: "saude", name: "Saúde", color: "emerald" },
  { id: "estudos", name: "Estudos", color: "purple" },
  { id: "criador", name: "Criador", color: "sky" },
  { id: "pessoal", name: "Pessoal", color: "amber" },
];

export function createDefaultHabits(waterGoalMl = 2500): HabitDefinition[] {
  return [
    {
      id: "habit-suplementacao",
      name: "Suplementação",
      kind: "boolean",
      dailyTarget: 1,
      icon: "pill",
    },
    {
      id: "habit-agua",
      name: "Água",
      kind: "quantitative",
      unit: "ml",
      dailyTarget: waterGoalMl,
      icon: "droplets",
      isWater: true,
    },
    {
      id: "habit-treino",
      name: "Treino",
      kind: "boolean",
      dailyTarget: 1,
      icon: "dumbbell",
    },
    {
      id: "habit-estudos",
      name: "Estudos",
      kind: "boolean",
      dailyTarget: 1,
      icon: "brain",
    },
    {
      id: "habit-leitura",
      name: "Leitura",
      kind: "boolean",
      dailyTarget: 1,
      icon: "book",
    },
  ];
}

export function createEmptyState(referenceDate: Date = new Date()): AppState {
  const nowIso = referenceDate.toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      name: "",
      waterGoalMl: 2500,
      onboardingCompleted: false,
      enabledModules: [...DEFAULT_ENABLED_MODULES],
      yearlyBooksGoal: 12,
      createdAt: nowIso,
    },
    taskCategories: DEFAULT_TASK_CATEGORIES.map((c) => ({ ...c })),
    tasks: [],
    routineBlocks: [
      {
        id: "routine-1",
        startTime: "07:00",
        endTime: "08:00",
        title: "Rotina matinal, hidratação e suplementação",
        category: "saude",
        completedDates: [],
      },
      {
        id: "routine-2",
        startTime: "09:00",
        endTime: "11:30",
        title: "Bloco de foco profundo (prioridade do dia)",
        category: "foco",
        completedDates: [],
      },
      {
        id: "routine-3",
        startTime: "18:00",
        endTime: "19:15",
        title: "Treino de força ou cardio",
        category: "saude",
        completedDates: [],
      },
      {
        id: "routine-4",
        startTime: "21:30",
        endTime: "22:15",
        title: "Leitura sem telas e revisão do dia",
        category: "pessoal",
        completedDates: [],
      },
    ],
    habits: createDefaultHabits(2500),
    habitLogs: {},
    goalCategories: DEFAULT_GOAL_CATEGORIES.map((c) => ({ ...c })),
    goals: [],
    books: [],
    quotes: [],
    notes: [],
    contentItems: [],
  };
}

export function createInitialStateFromOnboarding(
  payload: OnboardingPayload,
  referenceDate: Date = new Date()
): AppState {
  const base = createEmptyState(referenceDate);
  const ensuredModules: ModuleId[] = payload.enabledModules.includes("overview")
    ? payload.enabledModules
    : ["overview", ...payload.enabledModules];

  const syncedHabits = payload.habits.map((h) =>
    h.isWater ? { ...h, dailyTarget: payload.waterGoalMl } : h
  );

  return {
    ...base,
    profile: {
      ...base.profile,
      name: payload.name.trim() || "Creativo",
      waterGoalMl: payload.waterGoalMl,
      onboardingCompleted: true,
      enabledModules: ensuredModules,
    },
    habits: syncedHabits,
  };
}

/**
 * Generates deterministic, realistic PT-BR demo data anchored to the user's current date.
 */
export function createDemoState(referenceDate: Date = new Date()): AppState {
  const todayKey = toDateKey(referenceDate);
  const nowIso = referenceDate.toISOString();
  const waterGoalMl = 3000;
  const habits = createDefaultHabits(waterGoalMl);

  const habitLogs: HabitLogMap = {};

  for (let offset = 364; offset >= 1; offset--) {
    const dayDate = addDaysToDate(referenceDate, -offset);
    const key = toDateKey(dayDate);
    const seed =
      (offset * 37 + dayDate.getDate() * 13 + dayDate.getMonth() * 7) % 100;

    const isRecentStreak = offset <= 11;
    const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;

    const supDone = isRecentStreak ? true : seed > 18;
    const waterVal = isRecentStreak
      ? waterGoalMl
      : seed > 28
        ? waterGoalMl
        : seed > 12
          ? 2000
          : 1250;
    const treinoDone = isRecentStreak
      ? offset % 4 !== 0
      : !isWeekend && seed > 32;
    const estudosDone = isRecentStreak ? true : seed > 24;
    const leituraDone = isRecentStreak ? offset % 5 !== 0 : seed > 36;

    habitLogs[key] = {
      "habit-suplementacao": supDone ? 1 : 0,
      "habit-agua": waterVal,
      "habit-treino": treinoDone ? 1 : 0,
      "habit-estudos": estudosDone ? 1 : 0,
      "habit-leitura": leituraDone ? 1 : 0,
    };
  }

  habitLogs[todayKey] = {
    "habit-suplementacao": 1,
    "habit-agua": 1750,
    "habit-treino": 1,
    "habit-estudos": 0,
    "habit-leitura": 0,
  };

  const dayKey = (delta: number) =>
    toDateKey(addDaysToDate(referenceDate, delta));

  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      name: "Creativo",
      waterGoalMl,
      onboardingCompleted: true,
      enabledModules: [...DEFAULT_ENABLED_MODULES],
      yearlyBooksGoal: 18,
      createdAt: addDaysToDate(referenceDate, -120).toISOString(),
    },
    taskCategories: DEFAULT_TASK_CATEGORIES.map((c) => ({ ...c })),
    tasks: [
      {
        id: "task-1",
        title: "Revisar arquitetura e metas prioritárias da semana",
        description:
          "Validar prioridades do trimestre, alinhar entregas técnicas e definir os 3 blocos de foco profundo.",
        dateKey: todayKey,
        startDate: todayKey,
        time: "09:00",
        category: "foco",
        completed: true,
        checklist: [
          { id: "tc-1", text: "Revisar metas de 2027 ativas", done: true },
          { id: "tc-2", text: "Bloquear manhãs no calendário", done: true },
        ],
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
      {
        id: "task-2",
        title: "Sessão de estudo profundo: sistemas distribuídos e UX",
        description:
          "Ler capítulo técnico, anotar padrões de arquitetura e criar resumo prático nas Notas.",
        dateKey: todayKey,
        startDate: dayKey(-7),
        time: "10:30",
        category: "estudos",
        completed: true,
        checklist: [
          { id: "tc-3", text: "Estudar 45 min sem distrações", done: true },
          { id: "tc-4", text: "Salvar 3 insights na aba Notas", done: false },
        ],
        recurrence: { type: "weekdays" },
        completedDates: [todayKey, dayKey(-1)],
        createdAt: nowIso,
      },
      {
        id: "task-3",
        title: "Escrever roteiro do Reels sobre organização pessoal",
        description:
          "Criar gancho visual de 3 segundos e estruturar demonstração prática do Creative Life.",
        dateKey: todayKey,
        time: "14:00",
        category: "criador",
        completed: false,
        checklist: [
          { id: "tc-5", text: "Definir gancho principal", done: true },
          { id: "tc-6", text: "Listar cenas de tela", done: false },
        ],
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
      {
        id: "task-4",
        title: "Treino de superiores + 15 min de mobilidade",
        dateKey: todayKey,
        startDate: dayKey(-14),
        time: "18:00",
        category: "saude",
        completed: false,
        recurrence: { type: "weekly", daysOfWeek: [1, 3, 5] },
        completedDates: [dayKey(-2)],
        createdAt: nowIso,
      },
      {
        id: "task-5",
        title: "Ler 25 páginas de Hábitos Atômicos antes de dormir",
        dateKey: todayKey,
        startDate: dayKey(-5),
        time: "21:30",
        category: "pessoal",
        completed: false,
        recurrence: { type: "daily" },
        completedDates: [dayKey(-1)],
        createdAt: nowIso,
      },
      {
        id: "task-6",
        title: "Consolidar planilha de investimentos mensal",
        dateKey: dayKey(1),
        time: "09:30",
        category: "foco",
        completed: false,
        recurrence: { type: "monthly" },
        createdAt: nowIso,
      },
      {
        id: "task-7",
        title: "Gravar B-rolls de mesa minimalista para Carrossel",
        dateKey: dayKey(1),
        time: "15:00",
        category: "criador",
        completed: false,
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
      {
        id: "task-8",
        title: "Corrida leve 6km no parque",
        dateKey: dayKey(2),
        time: "07:15",
        category: "saude",
        completed: false,
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
      {
        id: "task-9",
        title: "Revisão semanal e limpeza de caixa de entrada",
        dateKey: dayKey(3),
        time: "16:30",
        category: "pessoal",
        completed: false,
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
      {
        id: "task-10",
        title: "Finalizar estudo de caso de design de produto",
        dateKey: dayKey(-1),
        time: "11:00",
        category: "estudos",
        completed: false,
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
      {
        id: "task-inbox-1",
        title: "Organizar pasta de referências visuais para novos projetos",
        dateKey: "",
        category: "criador",
        completed: false,
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
      {
        id: "task-inbox-2",
        title: "Pesquisar opções de cadeira ergonômica para o escritório",
        dateKey: "",
        category: "pessoal",
        completed: false,
        recurrence: { type: "none" },
        createdAt: nowIso,
      },
    ],
    routineBlocks: [
      {
        id: "routine-1",
        startTime: "07:00",
        endTime: "08:00",
        title: "Despertar, 500ml de água, suplementação e sol",
        category: "saude",
        completedDates: [todayKey, dayKey(-1)],
      },
      {
        id: "routine-2",
        startTime: "09:00",
        endTime: "11:30",
        title: "Deep Work: entrega principal do dia sem notificações",
        category: "foco",
        completedDates: [todayKey, dayKey(-1)],
      },
      {
        id: "routine-3",
        startTime: "14:00",
        endTime: "15:30",
        title: "Bloco criativo: roteiro, conteúdo e estudos aplicados",
        category: "criador",
        completedDates: [dayKey(-1)],
      },
      {
        id: "routine-4",
        startTime: "18:00",
        endTime: "19:15",
        title: "Treino físico e recuperação",
        category: "saude",
        completedDates: [dayKey(-1)],
      },
      {
        id: "routine-5",
        startTime: "21:30",
        endTime: "22:15",
        title: "Leitura offline e planejamento rápido do amanhã",
        category: "pessoal",
        completedDates: [dayKey(-1)],
      },
    ],
    habits,
    habitLogs,
    goalCategories: DEFAULT_GOAL_CATEGORIES.map((c) => ({ ...c })),
    goals: [
      {
        id: "goal-saude",
        title: "Correr meia maratona (21km) abaixo de 1h55",
        description:
          "Construir base aeróbica sustentável com 4 treinos semanais, fortalecimento e sono regulado.",
        area: "saude",
        progress: 50,
        targetDate: dayKey(140),
        horizon: "6m",
        milestones: [
          { id: "ms-1", title: "Completar 10km em ritmo constante", completed: true },
          { id: "ms-2", title: "Atingir volume de 35km por semana", completed: true },
          { id: "ms-3", title: "Prova teste de 15km abaixo de 1h20", completed: false },
          { id: "ms-4", title: "Cruzar os 21km no tempo alvo", completed: false },
        ],
        createdAt: addDaysToDate(referenceDate, -40).toISOString(),
      },
      {
        id: "goal-estudos",
        title: "Dominar Arquitetura de Produto e IA Aplicada",
        description:
          "Publicar 3 projetos reais completos combinando design system autoral e engenharia moderna.",
        area: "estudos",
        progress: 67,
        targetDate: dayKey(60),
        horizon: "3m",
        milestones: [
          { id: "ms-5", title: "Concluir trilha avançada de Next.js e TypeScript", completed: true },
          { id: "ms-6", title: "Lançar Creative Life v2 em produção", completed: true },
          { id: "ms-7", title: "Documentar estudos de caso no portfólio", completed: false },
        ],
        createdAt: addDaysToDate(referenceDate, -30).toISOString(),
      },
      {
        id: "goal-financeiro",
        title: "Consolidar reserva de 12 meses + carteira global",
        description:
          "Aportes mensais automáticos disciplinados mantendo custo de vida enxuto e previsível.",
        area: "financeiro",
        progress: 50,
        targetDate: dayKey(290),
        horizon: "annual",
        milestones: [
          { id: "ms-8", title: "Fechar 6 meses de liquidez imediata", completed: true },
          { id: "ms-9", title: "Automatizar aporte mensal no dia 5", completed: true },
          { id: "ms-10", title: "Atingir 12 meses de reserva total", completed: false },
          { id: "ms-11", title: "Diversificar 30% em ativos internacionais", completed: false },
        ],
        createdAt: addDaysToDate(referenceDate, -75).toISOString(),
      },
      {
        id: "goal-pessoal",
        title: "Ler 18 livros essenciais e manter diário semanal",
        description:
          "Trocar 30 minutos de scroll noturno por leitura intencional e registro de ideias-chave.",
        area: "pessoal",
        progress: 48,
        targetDate: dayKey(305),
        horizon: "annual",
        milestones: [],
        createdAt: addDaysToDate(referenceDate, -60).toISOString(),
      },
      {
        id: "goal-criador",
        title: "Escalar comunidade Creative Life para 25k seguidores",
        description:
          "Consistência de 3 peças semanais multiplataforma sobre rotina, design e foco criativo.",
        area: "criador",
        progress: 67,
        targetDate: dayKey(12),
        horizon: "3m",
        milestones: [
          { id: "ms-15", title: "Definir identidade visual Obsidian + Purple + Lime", completed: true },
          { id: "ms-16", title: "Publicar 20 vídeos curtos com retenção > 40%", completed: true },
          { id: "ms-17", title: "Lançar série semanal de bastidores", completed: false },
        ],
        createdAt: addDaysToDate(referenceDate, -78).toISOString(),
      },
    ],
    books: [
      {
        id: "book-1",
        title: "Hábitos Atômicos",
        author: "James Clear",
        totalPages: 320,
        currentPage: 214,
        status: "reading",
        startedAt: dayKey(-18),
      },
      {
        id: "book-2",
        title: "Trabalho Focado (Deep Work)",
        author: "Cal Newport",
        totalPages: 288,
        currentPage: 112,
        status: "reading",
        startedAt: dayKey(-9),
      },
      {
        id: "book-3",
        title: "Essencialismo",
        author: "Greg McKeown",
        totalPages: 272,
        currentPage: 272,
        status: "finished",
        rating: 5,
        startedAt: dayKey(-60),
        finishedAt: dayKey(-28),
      },
      {
        id: "book-4",
        title: "Roube Como um Artista",
        author: "Austin Kleon",
        totalPages: 160,
        currentPage: 160,
        status: "finished",
        rating: 4,
        startedAt: dayKey(-92),
        finishedAt: dayKey(-74),
      },
    ],
    quotes: [
      {
        id: "quote-1",
        bookId: "book-1",
        bookTitle: "Hábitos Atômicos",
        text: "Você não sobe ao nível dos seus objetivos. Você cai ao nível dos seus sistemas.",
        page: 34,
        createdAt: nowIso,
      },
      {
        id: "quote-2",
        bookId: "book-3",
        bookTitle: "Essencialismo",
        text: "Se você não priorizar a sua vida, alguém fará isso por você.",
        page: 19,
        createdAt: nowIso,
      },
      {
        id: "quote-3",
        bookId: "book-2",
        bookTitle: "Trabalho Focado (Deep Work)",
        text: "A clareza sobre o que importa traz clareza sobre o que não importa.",
        page: 88,
        createdAt: nowIso,
      },
    ],
    notes: [
      {
        id: "note-1",
        title: "Sistema semanal de foco profundo",
        pinned: true,
        content:
          "Princípios da minha semana: proteger as manhãs de segunda a quinta para entregas de alta alavancagem, definir no máximo 3 prioridades reais por dia e agrupar mensagens após 14h.",
        contentHtml:
          "<h2>Princípios da minha semana</h2><p>Proteger as manhãs de segunda a quinta para entregas de alta alavancagem.</p><ul><li>Definir no máximo <strong>3 prioridades reais</strong> por dia</li><li>Agrupar mensagens e reuniões após 14h</li><li>Fechar o computador com o dia seguinte já rascunhado</li></ul>",
        tags: ["Produtividade", "Rotina"],
        checklist: [
          { id: "nc-1", text: "Silenciar notificações até 11h30", checked: true },
          { id: "nc-2", text: "Deixar garrafa de 1L na mesa ao acordar", checked: true },
          { id: "nc-3", text: "Revisar metas 2027 todo domingo à noite", checked: false },
        ],
        createdAt: addDaysToDate(referenceDate, -14).toISOString(),
        updatedAt: addDaysToDate(referenceDate, -1).toISOString(),
      },
      {
        id: "note-2",
        title: "Ideias de séries para Redes Sociais",
        content:
          "Formatos com maior salvamento: carrosséis visuais comparando antes e depois de organização semanal e bastidores reais de construção do Creative Life.",
        contentHtml:
          "<h2>Formatos com maior salvamento</h2><p>Carrosséis visuais comparando antes e depois de organização semanal e bastidores reais de construção do Creative Life.</p><blockquote>Mostrar processo gera mais conexão do que resultado pronto.</blockquote>",
        tags: ["Conteúdo", "Criador"],
        checklist: [
          { id: "nc-4", text: "Testar gancho direto nos 2 primeiros segundos", checked: true },
          { id: "nc-5", text: "Criar template Obsidian + Purple para carrossel", checked: false },
        ],
        createdAt: addDaysToDate(referenceDate, -10).toISOString(),
        updatedAt: addDaysToDate(referenceDate, -2).toISOString(),
      },
      {
        id: "note-3",
        title: "Checklist de leitura ativa",
        content:
          "Ao finalizar cada capítulo, resumir uma ideia aplicável em até 3 linhas e salvar a citação mais forte na aba Leituras.",
        contentHtml:
          "<p>Ao finalizar cada capítulo, resumir <strong>uma ideia aplicável</strong> em até 3 linhas e salvar a citação mais forte na aba Leituras.</p>",
        tags: ["Leitura", "Estudos"],
        checklist: [
          { id: "nc-6", text: "Registrar página da citação", checked: true },
          { id: "nc-7", text: "Transformar 1 insight em experimento semanal", checked: false },
        ],
        createdAt: addDaysToDate(referenceDate, -7).toISOString(),
        updatedAt: addDaysToDate(referenceDate, -3).toISOString(),
      },
      {
        id: "note-4",
        title: "Protocolo de energia e sono",
        content:
          "Luz natural nos primeiros 20 minutos do dia, cafeína apenas até 14h e redução de telas 45 minutos antes de dormir.",
        contentHtml:
          "<p>Luz natural nos primeiros 20 minutos do dia, cafeína apenas até 14h e redução de telas 45 minutos antes de dormir.</p>",
        tags: ["Saúde"],
        checklist: [
          { id: "nc-8", text: "Bater meta de água antes das 20h", checked: false },
          { id: "nc-9", text: "Preparar roupa de treino na noite anterior", checked: true },
        ],
        createdAt: addDaysToDate(referenceDate, -5).toISOString(),
        updatedAt: nowIso,
      },
    ],
    contentItems: [
      {
        id: "content-1",
        title: "Como organizei minha rotina inteira em 1 tela",
        platform: "instagram",
        format: "reels",
        pillar: "Sistemas & Rotina",
        stage: "production",
        scheduledDate: dayKey(2),
        hook: "Você não precisa de 7 apps diferentes para ter consistência.",
        script:
          "Cena 1: tela do Creative Life abrindo no painel geral.\nCena 2: mostrar agenda mensal e hábitos.\nCena 3: fechamento com mapa de consistência de 16 semanas.",
        checklist: [
          { id: "cc-1", label: "Definir gancho visual de 3 segundos", done: true },
          { id: "cc-2", label: "Gravar captura em alta resolução", done: true },
          { id: "cc-3", label: "Editar cortes dinâmicos e trilha", done: false },
          { id: "cc-4", label: "Revisar legenda e CTA", done: false },
        ],
        createdAt: nowIso,
      },
      {
        id: "content-2",
        title: "5 hábitos simples que mudaram meu foco",
        platform: "linkedin",
        format: "carousel",
        pillar: "Hábitos",
        stage: "scheduled",
        scheduledDate: dayKey(1),
        hook: "Consistência não é força de vontade: é design de ambiente.",
        script:
          "Slide 1: Capa Obsidian + Purple + Neon Lime.\nSlides 2-6: Água, Suplementação, Bloco de Foco, Treino, Leitura.\nSlide 7: Resumo salvável.",
        checklist: [
          { id: "cc-5", label: "Finalizar copy dos 7 slides", done: true },
          { id: "cc-6", label: "Exportar PDF em alta resolução", done: true },
          { id: "cc-7", label: "Agendar publicação às 08h30", done: true },
        ],
        createdAt: nowIso,
      },
      {
        id: "content-3",
        title: "Planejamento de domingo em 15 minutos (tour completo)",
        platform: "youtube",
        format: "long-video",
        pillar: "Planejamento",
        stage: "script",
        scheduledDate: dayKey(5),
        hook: "Sua segunda-feira começa na calma do seu domingo à noite.",
        script:
          "Mostrar visão Hoje, Semana e Mês, tarefas recorrentes e revisão de metas de 2027.",
        checklist: [
          { id: "cc-8", label: "Estruturar narrativa em 3 atos", done: true },
          { id: "cc-9", label: "Preparar thumbnail e título", done: false },
        ],
        createdAt: nowIso,
      },
      {
        id: "content-4",
        title: "Bastidores: calculadora de ritmo para ler 18 livros no ano",
        platform: "tiktok",
        format: "tiktok",
        pillar: "Leitura",
        stage: "idea",
        scheduledDate: dayKey(7),
        hook: "Quantas páginas por dia faltam para terminar seu livro atual?",
        script:
          "Vídeo curto de 35s mostrando a calculadora de ritmo ao vivo no Creative Life.",
        checklist: [
          { id: "cc-10", label: "Gravar gancho direto olhando para câmera", done: false },
        ],
        createdAt: nowIso,
      },
      {
        id: "content-5",
        title: "Por que quebro metas grandes em marcos trimestrais",
        platform: "x",
        format: "thread",
        pillar: "Metas",
        stage: "idea",
        scheduledDate: dayKey(9),
        hook: "Metas vagas viram culpa. Marcos claros viram ação semanal.",
        script:
          "Thread de 6 tweets mostrando como estruturar metas por área da vida sem sobrecarga.",
        checklist: [
          { id: "cc-11", label: "Escrever tweet de abertura e CTA final", done: false },
        ],
        createdAt: nowIso,
      },
      {
        id: "content-6",
        title: "Tour rápido pelo meu setup de trabalho focado",
        platform: "threads",
        format: "single-post",
        pillar: "Lifestyle Criativo",
        stage: "posted",
        scheduledDate: dayKey(-3),
        hook: "Menos ruído visual na mesa significa mais clareza na mente.",
        script:
          "Foto minimalista do setup com Creative Life em modo escuro e reflexão curta.",
        checklist: [
          { id: "cc-12", label: "Publicar e responder comentários", done: true },
        ],
        createdAt: nowIso,
      },
    ],
  };
}
