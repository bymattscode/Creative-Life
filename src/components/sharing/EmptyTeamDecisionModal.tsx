"use client";

import React, { useState } from "react";
import { Archive, Loader2, Trash2, Users } from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { GlassModal } from "@/components/ui/GlassModal";

export function EmptyTeamDecisionModal() {
  const {
    emptyTeamDecision,
    clearEmptyTeamDecision,
    updateTeamBoard,
    deleteTeamBoard,
  } = useCreativeLife();

  const [busyAction, setBusyAction] = useState<"archive" | "delete" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const open = Boolean(emptyTeamDecision);
  const teamId = emptyTeamDecision?.teamId ?? "";
  const teamName = emptyTeamDecision?.teamName ?? "";

  const handleArchive = async () => {
    if (!teamId || busyAction) return;
    setBusyAction("archive");
    setError(null);
    const res = await updateTeamBoard(teamId, { status: "archived" });
    setBusyAction(null);
    if (!res.ok) {
      setError(res.error || "Não foi possível arquivar o quadro agora.");
      return;
    }
    clearEmptyTeamDecision();
  };

  const handleDelete = async () => {
    if (!teamId || busyAction) return;
    setBusyAction("delete");
    setError(null);
    const res = await deleteTeamBoard(teamId);
    setBusyAction(null);
    if (!res.ok) {
      setError(res.error || "Não foi possível deletar o quadro agora.");
      return;
    }
    clearEmptyTeamDecision();
  };

  return (
    <GlassModal
      open={open}
      onClose={() => {
        if (!busyAction) clearEmptyTeamDecision();
      }}
      dismissible={!busyAction}
      title="Não há mais participantes neste quadro"
      description={`O quadro "${teamName}" ficou apenas com você. Escolha se prefere arquivá-lo em Quadros salvos ou deletá-lo.`}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
          <Users className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-lime-text)]" />
          <p>
            Seu <strong className="text-[var(--text-primary)]">Meu Espaço</strong>{" "}
            individual nunca é afetado por esta decisão.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleArchive()}
            className="w-full flex items-center justify-between gap-3 rounded-2xl border border-lime-600/45 bg-lime-500/[0.07] dark:border-[#BEF264]/50 dark:bg-[#BEF264]/[0.06] hover:bg-lime-500/[0.11] dark:hover:bg-[#BEF264]/[0.10] px-4 py-3 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <div className="min-w-0">
              <p className="font-display text-xs font-bold text-[var(--text-primary)]">
                Manter quadro salvo
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Arquiva todo o conteúdo e histórico em Salvos para consultar ou
                reativar depois.
              </p>
            </div>
            {busyAction === "archive" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent-lime-text)]" />
            ) : (
              <Archive className="h-4 w-4 shrink-0 text-[var(--accent-lime-text)]" />
            )}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleDelete()}
            className="w-full flex items-center justify-between gap-3 rounded-2xl border border-red-500/25 bg-red-500/[0.08] hover:bg-red-500/15 px-4 py-3 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <div className="min-w-0">
              <p className="font-display text-xs font-bold text-red-600 dark:text-red-400">
                Deletar quadro
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Exclui permanentemente o quadro da equipe e seu histórico.
              </p>
            </div>
            {busyAction === "delete" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-red-500" />
            ) : (
              <Trash2 className="h-4 w-4 shrink-0 text-red-500" />
            )}
          </button>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={clearEmptyTeamDecision}
            className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Manter ativo por enquanto
          </button>
        </div>
      </div>
    </GlassModal>
  );
}
