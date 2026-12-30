"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Download,
  Droplets,
  Eye,
  EyeOff,
  Loader2,
  MessageCircle,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import {
  formatBrazilWhatsappMask,
  formatStoredWhatsappForDisplay,
  isValidBrazilWhatsapp,
  normalizeWhatsappToE164Digits,
  WHATSAPP_INVALID_ERROR,
  WHATSAPP_LGPD_NOTICE,
} from "@/lib/whatsapp";
import {
  MODULE_METADATA,
  parseBackupJson,
  storageRepository,
  type AppState,
  type HabitKind,
  type ModuleId,
} from "@/lib/storage";
import { GlassModal } from "@/components/ui/GlassModal";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { GoogleCalendarSection } from "@/components/settings/GoogleCalendarSection";

const ALL_MODULES: ModuleId[] = [
  "overview",
  "week",
  "habits",
  "goals",
  "reading",
  "notes",
  "content",
];

function SettingsModalContent() {
  const { user, isSupabaseEnabled, userWhatsapp, saveUserWhatsapp } = useAuth();
  const {
    state,
    todayKey,
    isSandbox,
    setIsSettingsOpen,
    openNotificationsModal,
    setIsTutorialOpen,
    pushActiveOnDevice,
    updateProfile,
    toggleModule,
    addHabit,
    updateHabit,
    toggleHabitHidden,
    deleteHabit,
    importBackupState,
    resetAccount,
  } = useCreativeLife();

  const isCloudSignedIn = Boolean(isSupabaseEnabled && user && !isSandbox);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(state.profile.name);
  const [waterGoalDraft, setWaterGoalDraft] = useState(
    String(state.profile.waterGoalMl)
  );
  const [whatsappDraft, setWhatsappDraft] = useState(() =>
    formatStoredWhatsappForDisplay(userWhatsapp)
  );
  const [whatsappError, setWhatsappError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [habitTargetDrafts, setHabitTargetDrafts] = useState<
    Record<string, string>
  >({});
  const [savedFeedback, setSavedFeedback] = useState(false);

  // Add habit inline form
  const [habitName, setHabitName] = useState("");
  const [habitKind, setHabitKind] = useState<HabitKind>("boolean");
  const [habitTarget, setHabitTarget] = useState("30");
  const [habitUnit, setHabitUnit] = useState("min");

  // Backup import state
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    state: AppState;
  } | null>(null);
  const [isImportingBackup, setIsImportingBackup] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [confirmReset, setConfirmReset] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProfile) return;

    setWhatsappError(null);

    if (isCloudSignedIn) {
      const trimmedWhatsapp = whatsappDraft.trim();
      if (trimmedWhatsapp.length > 0) {
        if (!isValidBrazilWhatsapp(trimmedWhatsapp)) {
          setWhatsappError(WHATSAPP_INVALID_ERROR);
          return;
        }
        const normalizedNext = normalizeWhatsappToE164Digits(trimmedWhatsapp);
        if (normalizedNext && normalizedNext !== userWhatsapp) {
          setIsSavingProfile(true);
          const saveRes = await saveUserWhatsapp(trimmedWhatsapp, "settings");
          setIsSavingProfile(false);
          if (!saveRes.ok) {
            setWhatsappError(
              saveRes.error ?? "Não foi possível salvar seu WhatsApp agora."
            );
            return;
          }
        }
      }
    }

    const parsedWater = Number(waterGoalDraft);
    const safeWater = Math.max(
      500,
      Math.min(
        8000,
        Number.isFinite(parsedWater) && parsedWater > 0 ? parsedWater : 2500
      )
    );
    setWaterGoalDraft(String(safeWater));
    const waterHabit = state.habits.find(
      (h) => h.isWater || h.id === "habit-agua"
    );
    if (waterHabit) {
      setHabitTargetDrafts((prev) => {
        const next = { ...prev };
        delete next[waterHabit.id];
        return next;
      });
    }
    updateProfile({
      name: name.trim() || "Creativo",
      waterGoalMl: safeWater,
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = habitName.trim();
    if (!clean) return;
    addHabit({
      name: clean,
      kind: habitKind,
      dailyTarget:
        habitKind === "quantitative"
          ? Math.max(1, Number(habitTarget) || 1)
          : 1,
      unit: habitKind === "quantitative" ? habitUnit.trim() || "un" : undefined,
      icon: "sparkles",
    });
    setHabitName("");
  };

  const handleExportBackup = () => {
    const json = storageRepository.exportJson(state);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `creative-life-backup-${todayKey}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleBackupFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setImportFeedback(null);
    setPendingImport(null);

    if (file.size > 5 * 1024 * 1024) {
      setImportFeedback({
        type: "error",
        text: "O arquivo é muito grande (máximo de 5 MB).",
      });
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed.ok) {
        setImportFeedback({ type: "error", text: parsed.error });
        return;
      }
      setPendingImport({ fileName: file.name, state: parsed.state });
    } catch {
      setImportFeedback({
        type: "error",
        text: "Não foi possível ler o arquivo selecionado.",
      });
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || isImportingBackup) return;
    const target = pendingImport;
    setImportFeedback(null);
    setIsImportingBackup(true);

    const res = await importBackupState(target.state);
    setIsImportingBackup(false);
    setPendingImport(null);

    // Local state is already restored even if cloud sync returns an offline warning
    setName(target.state.profile.name);
    setWaterGoalDraft(String(target.state.profile.waterGoalMl));

    if (!res.ok) {
      setImportFeedback({
        type: "error",
        text: res.error ?? "Não foi possível importar o backup.",
      });
      return;
    }

    setImportFeedback({
      type: "success",
      text: "Backup importado com sucesso!",
    });
  };

  return (
    <div className="space-y-7">
      {/* Profile & Water Target */}
      <form onSubmit={handleSaveProfile} className="space-y-4">
        <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
          Perfil e hidratação
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="settings-name"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Seu nome
            </label>
            <input
              id="settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Seu nome"
              className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="settings-water"
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              <Droplets className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
              Meta diária de água (ml)
            </label>
            <input
              id="settings-water"
              type="number"
              min={500}
              max={8000}
              step={100}
              value={waterGoalDraft}
              onChange={(e) => setWaterGoalDraft(e.target.value)}
              placeholder="2500"
              className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>

        {isCloudSignedIn && (
          <div className="space-y-1.5">
            <label
              htmlFor="settings-whatsapp"
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
              WhatsApp (com DDD)
            </label>
            <input
              id="settings-whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              disabled={isSavingProfile}
              value={whatsappDraft}
              onChange={(e) => {
                setWhatsappDraft(formatBrazilWhatsappMask(e.target.value));
                if (whatsappError) setWhatsappError(null);
              }}
              placeholder="(61) 99999-8888"
              className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums disabled:opacity-60"
            />
            {whatsappError && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{whatsappError}</span>
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              {WHATSAPP_LGPD_NOTICE}
            </p>
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isSavingProfile}
            className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSavingProfile ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#09090B]" />
                <span>Salvando...</span>
              </>
            ) : savedFeedback ? (
              <>
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Salvo</span>
              </>
            ) : (
              <span>Salvar alterações</span>
            )}
          </button>
        </div>
      </form>

      {/* Notifications Section */}
      {!isSandbox && (
        <div className="space-y-3 pt-5 border-t border-[var(--border-glass)]">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Notificações
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Gerencie alertas de tarefas com horário, hábitos e meta de água neste dispositivo.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsSettingsOpen(false);
              openNotificationsModal({ autoPrompt: false });
            }}
            className="w-full flex items-center justify-between gap-3 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] px-4 py-3.5 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  pushActiveOnDevice
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                    : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
                }`}
              >
                {pushActiveOnDevice ? (
                  <BellRing className="h-4 w-4" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Alertas push neste dispositivo
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      pushActiveOnDevice
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                        : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        pushActiveOnDevice
                          ? "bg-[var(--accent-lime-fill)]"
                          : "bg-[var(--text-muted)]"
                      }`}
                    />
                    {pushActiveOnDevice ? "Ativas" : "Inativas"}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                  {pushActiveOnDevice
                    ? "Personalize horários, lembretes ou envie um teste."
                    : "Ative para receber lembretes no celular ou computador."}
                </p>
              </div>
            </div>

            <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
          </button>
        </div>
      )}

      {/* Google Calendar Integration */}
      {!isSandbox && <GoogleCalendarSection />}

      {/* Active Modules */}
      <div className="space-y-3 pt-5 border-t border-[var(--border-glass)]">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
            Módulos ativos
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            A barra de navegação exibe somente os módulos habilitados abaixo.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ALL_MODULES.map((id) => {
            const meta = MODULE_METADATA[id];
            const enabled =
              id === "overview" || state.profile.enabledModules.includes(id);

            return (
              <button
                key={id}
                type="button"
                disabled={meta.locked}
                onClick={() => toggleModule(id)}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                  meta.locked ? "cursor-default" : "cursor-pointer"
                } ${
                  enabled
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                    : "border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {meta.label}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {meta.locked ? "Obrigatório" : meta.description}
                  </p>
                </div>
                <span
                  className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    enabled ? "bg-[#B8FF00]" : "bg-[var(--border-strong)]"
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full transition-transform ${
                      enabled
                        ? "translate-x-4 bg-[#09090B]"
                        : "translate-x-0 bg-white dark:bg-white/90"
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Manage Habits (All habits editable, hideable, and deletable) */}
      <div className="space-y-3 pt-5 border-t border-[var(--border-glass)]">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
            Hábitos diários
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Oculte temporariamente ou remova qualquer hábito, inclusive Água.
          </p>
        </div>

        <div className="space-y-2">
          {state.habits.map((habit) => {
            const draftVal =
              habitTargetDrafts[habit.id] ?? String(habit.dailyTarget);

            return (
              <div
                key={habit.id}
                className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 ${
                  habit.hidden
                    ? "border-dashed border-black/[0.08] dark:border-white/[0.08] bg-transparent opacity-70"
                    : "border-black/[0.08] dark:border-white/[0.08] bg-black/[0.025] dark:bg-white/[0.03]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {habit.name}
                    </p>
                    {habit.hidden && (
                      <span className="rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
                        Oculto
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {habit.kind === "quantitative"
                      ? `Meta: ${habit.dailyTarget} ${habit.unit ?? ""}`
                      : "Check-in simples"}
                  </p>
                </div>

                {habit.kind === "quantitative" && (
                  <input
                    type="number"
                    min={1}
                    aria-label={`Meta diária de ${habit.name}`}
                    value={draftVal}
                    onChange={(e) => {
                      setHabitTargetDrafts((prev) => ({
                        ...prev,
                        [habit.id]: e.target.value,
                      }));
                      const parsed = Number(e.target.value);
                      if (Number.isFinite(parsed) && parsed >= 1) {
                        updateHabit(habit.id, { dailyTarget: parsed });
                        if (habit.isWater || habit.id === "habit-agua") {
                          setWaterGoalDraft(String(parsed));
                        }
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(draftVal);
                      const safe = Math.max(
                        1,
                        Number.isFinite(parsed) ? parsed : 1
                      );
                      updateHabit(habit.id, { dailyTarget: safe });
                      if (habit.isWater || habit.id === "habit-agua") {
                        setWaterGoalDraft(String(safe));
                      }
                      setHabitTargetDrafts((prev) => ({
                        ...prev,
                        [habit.id]: String(safe),
                      }));
                    }}
                    className="cl-input w-20 rounded-lg px-2 py-1 text-xs tabular-nums"
                  />
                )}

                <button
                  type="button"
                  onClick={() => toggleHabitHidden(habit.id)}
                  aria-label={
                    habit.hidden
                      ? `Mostrar hábito ${habit.name}`
                      : `Ocultar hábito ${habit.name}`
                  }
                  title={habit.hidden ? "Mostrar hábito" : "Ocultar hábito"}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {habit.hidden ? (
                    <Eye className="h-4 w-4" />
                  ) : (
                    <EyeOff className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => deleteHabit(habit.id)}
                  aria-label={`Excluir hábito ${habit.name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddHabit}
          className="flex flex-col sm:flex-row gap-2 pt-1"
        >
          <input
            type="text"
            value={habitName}
            onChange={(e) => setHabitName(e.target.value)}
            placeholder="Novo hábito..."
            className="cl-input flex-1 min-w-0 rounded-xl px-3 py-2 text-sm"
          />
          <GlassSelect
            value={habitKind}
            onChange={(val) => setHabitKind(val as HabitKind)}
            ariaLabel="Tipo de novo hábito"
            size="sm"
            className="sm:w-36"
            options={[
              { value: "boolean", label: "Simples" },
              { value: "quantitative", label: "Quantitativo" },
            ]}
          />
          {habitKind === "quantitative" && (
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={habitTarget}
                onChange={(e) => setHabitTarget(e.target.value)}
                placeholder="Meta"
                className="cl-input w-20 rounded-xl px-2.5 py-2 text-sm tabular-nums"
              />
              <input
                type="text"
                value={habitUnit}
                onChange={(e) => setHabitUnit(e.target.value)}
                placeholder="Un."
                className="cl-input w-20 rounded-xl px-2.5 py-2 text-sm"
              />
            </div>
          )}
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
            <span>Adicionar</span>
          </button>
        </form>
      </div>

      {/* Discreet Data & Account Management */}
      <div className="space-y-3 pt-5 border-t border-[var(--border-glass)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Dados e conta
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Exporte ou importe seu backup em JSON e gerencie os dados do seu espaço.
            </p>
          </div>

          {!isSandbox && (
            <button
              type="button"
              onClick={() => {
                setIsSettingsOpen(false);
                setIsTutorialOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-1.5 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
            >
              <Compass className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
              <span>Ver tutorial rápido</span>
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void handleBackupFileSelected(e)}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
            <span>Exportar backup (JSON)</span>
          </button>

          {!isSandbox && (
            <button
              type="button"
              disabled={isImportingBackup}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
              <span>Importar backup (JSON)</span>
            </button>
          )}

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Resetar conta</span>
            </button>
          ) : (
            <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/15 px-3 py-1.5">
              <span className="text-xs text-[var(--text-primary)]">
                Confirmar reset total?
              </span>
              <button
                type="button"
                onClick={async () => {
                  await resetAccount();
                }}
                className="rounded-full bg-red-600 hover:bg-red-500 px-3 py-1 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                Apagar tudo
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {pendingImport && (
          <div className="rounded-2xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] p-3.5 space-y-2.5">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Isso substituirá seus dados atuais pelo backup selecionado. Deseja continuar?
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                Arquivo: {pendingImport.fileName}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isImportingBackup}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-4 py-1.5 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-60"
              >
                {isImportingBackup ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#09090B]" />
                    <span>Importando...</span>
                  </>
                ) : (
                  <span>Confirmar importação</span>
                )}
              </button>
              <button
                type="button"
                disabled={isImportingBackup}
                onClick={() => setPendingImport(null)}
                className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {importFeedback && (
          <div
            role={importFeedback.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              importFeedback.type === "error"
                ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                : "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
            }`}
          >
            {importFeedback.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{importFeedback.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsModal() {
  const { isSettingsOpen, setIsSettingsOpen } = useCreativeLife();

  return (
    <GlassModal
      open={isSettingsOpen}
      onClose={() => setIsSettingsOpen(false)}
      title="Configurações do espaço"
      description="Personalize seu perfil, módulos ativos, hábitos diários e dados locais."
      maxWidthClass="max-w-2xl"
    >
      {isSettingsOpen && <SettingsModalContent />}
    </GlassModal>
  );
}
