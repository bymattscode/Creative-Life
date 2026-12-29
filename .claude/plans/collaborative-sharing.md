# Plan: Compartilhamento Colaborativo por Area (Creative Life)

## Scope

Implementacao de ponta a ponta do compartilhamento colaborativo por area estilo Figma, com isolamento server-side de modulos, convite `/convite/[token]`, presenca online, historico de autoria e filtro de colaborador no heatmap, preservando 100% do visual vidro fosco Obsidian + verde-limao e limpeza total para usuarios solo.

## Phases

### Phase 1: Schema, Tipos e Helpers Server-Side
- `supabase/migrations/0005_workspace_collaboration_rls.sql`: DDL idempotente alinhado ao schema real (`workspace_shares`, `workspace_activity_log`, RLS, grants `authenticated`/`service_role` e `supabase_realtime`).
- `src/lib/storage/types.ts` e `src/lib/storage/local-storage-repo.ts`: campos opcionais `updatedByName` e `updatedAt` nos itens principais (preservados em `migrateState` e importacao de backup).
- `src/lib/collaboration/types.ts`: tipos compartilhados (`ShareableModuleId`, `ShareRole`, `WorkspaceShareRecord`, `SharedWorkspaceSummary`, `ActivityLogEntry`, `OnlinePeer`, validacao segura de redirect `/convite/[token]`).
- `src/lib/collaboration/server.ts`: helpers server-side de resolucao de perfis, mascaramento de e-mail, fatiamento (`pickAllowedWorkspaceState`) e merge seguro por `allowed_modules` (`mergeAllowedWorkspaceState`).

### Phase 2: APIs Autenticadas e Exclusao de Conta
- `src/app/api/shares/route.ts` (`GET`, `POST`)
- `src/app/api/shares/[id]/route.ts` (`PATCH`, `DELETE`)
- `src/app/api/shares/invite/[token]/route.ts` (`GET`)
- `src/app/api/shares/invite/[token]/accept/route.ts` (`POST`)
- `src/app/api/workspace/shared/[ownerId]/route.ts` (`GET`, `PUT`)
- `src/app/api/workspace/activity/route.ts` (`GET`, `POST`)
- `src/app/api/account/delete/route.ts`: adicionar limpeza de `workspace_shares` e `workspace_activity_log`.

### Phase 3: Rota de Convite e Fluxo de Retorno Pos-Login
- `src/app/convite/[token]/page.tsx` e `src/components/sharing/InviteAcceptView.tsx`
- `src/context/AuthContext.tsx` e `src/components/CreativeLifeApp.tsx`: suporte seguro a `next=/convite/[token]` (e-mail/senha + Google OAuth) e `/?workspace=[ownerId]` apos aceitar.

### Phase 4: Contexto Colaborativo, Realtime, UI e Modulos
- `src/hooks/useWorkspaceCollaboration.ts` + integracao em `src/context/CreativeLifeContext.tsx`:
  - Troca entre `Meu Espaco` e espacos compartilhados, filtragem de modulos, guarda `isReadOnly`, sync em tempo real (`postgres_changes` + Broadcast), Presence (`onlinePeers`), log de atividade (`workspace_activity_log`) e autoria (`updatedByName`).
- `src/components/sharing/ShareWorkspaceModal.tsx` (modal Figma vidro fosco)
- `src/components/sharing/RecentActivityPopover.tsx` (popover condicional de atividade recente)
- `src/components/layout/TopNav.tsx` e `src/components/layout/MobileDock.tsx`: botao `Compartilhar`, seletor condicional de espaco, presenca online condicional, badge `Modo Leitura`, filtro de abas permitidas.
- `src/components/modules/WeekModule.tsx`, `ContentModule.tsx`, `GoalsModule.tsx`, `NotesModule.tsx`: indicador discreto `Editado por [Nome]` (condicional a colaboracao) e protecao de UX em `Modo Leitura`.
- `src/components/modules/HabitsModule.tsx`: filtro de perfil (`Todos`, `Voce`, colaboradores) no Mapa de Consistencia (condicional a colaboracao) recalculando heatmap e estatisticas via `workspace_activity_log`.

### Phase 5: Auditoria T2 (`critic` + `security-reviewer`) e `/verify-before-done`
- Auditoria paralela de seguranca (isolamento de modulos, RLS, auth/CSRF, open redirect, PII) e visual/UX (vidro fosco, zero glow verde, contraste WCAG AA dark/light, limpeza solo).
- Correcao de achados P0/P1, log do gate T2 em `~/.claude/autonomy-gates.jsonl` e validacao final `npx tsc --noEmit`, `npm run lint`, `npm run build`.
