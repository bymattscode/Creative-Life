# Plan: Quadros de Equipe Isolados, Fotos Reais, Hierarquia e Revogacao Instantanea

## Scope
Substituir o compartilhamento direto do espaco pessoal por Quadros de Equipe 100% isolados (`team_workspaces`, `team_members`, `team_activity_log`), adicionar fotos de perfil reais (`<UserAvatar />`) em todo o app, aplicar hierarquia `Proprietário > Administrador > Editor > Membro` com transferencia de propriedade, confirmacoes obrigatorias, expulsao instantanea em tempo real e decisao de arquivar/deletar quando o quadro ficar vazio.

## Phases

### Phase 1: Migration SQL, Roles, Tipos e Avatar Sync
- `supabase/migrations/0007_team_workspaces_and_roles.sql`
- `src/lib/collaboration/roles.ts`: hierarquia, labels PT-BR e guards (`canEditContent`, `canInviteMembers`, `canManageTarget`, `canTransferOwnership`, `canArchiveOrDeleteTeam`).
- `src/lib/storage/types.ts`, `src/lib/storage/local-storage-repo.ts`: `avatarUrl?` em `CollaborativeAssignee` e `ItemActivityEntry` (sanitizado HTTPS).
- `src/lib/collaboration/types.ts`, `src/lib/collaboration/server.ts`: tipos de `TeamWorkspaceSummary`, `TeamMemberItem`, `TeamRole`, `TeamStatus`, `resolveUserDisplayProfiles` com `avatarUrl` real (via `user_profiles.avatar_url` + fallback `auth.admin.getUserById`).
- `src/lib/storage/user-profile-repo.ts` e `src/context/AuthContext.tsx`: sincronizar `avatar_url` do Supabase Auth em `public.user_profiles` no login (fallback gracioso para `42703`).

### Phase 2: APIs de Quadros de Equipe, Convites e Exclusao de Conta
- `src/app/api/teams/route.ts` (`GET`, `POST`)
- `src/app/api/teams/[teamId]/route.ts` (`PATCH`, `DELETE`)
- `src/app/api/teams/[teamId]/members/route.ts` (`POST`)
- `src/app/api/teams/[teamId]/members/[memberId]/route.ts` (`PATCH`, `DELETE`)
- `src/app/api/teams/[teamId]/transfer/route.ts` (`POST`)
- `src/app/api/teams/[teamId]/workspace/route.ts` (`GET`, `PUT`)
- `src/app/api/teams/[teamId]/activity/route.ts` (`GET`, `POST`)
- `src/app/api/shares/invite/[token]/route.ts` e `accept/route.ts`: suporte prioritario a convites `team_members` (redirecionando para `/?team=<teamId>`).
- `src/app/api/account/delete/route.ts`: limpeza de `team_workspaces`, `team_members` e `team_activity_log`.

### Phase 3: Hook Colaborativo, Realtime de Expulsao e Contexto
- `src/hooks/useWorkspaceCollaboration.ts` e `src/context/CreativeLifeContext.tsx`:
  - Troca entre `Meu Espaço` e Quadros de Equipe ativos/arquivados (`activeTeamId`, `activeTeams`, `archivedTeams`).
  - Presenca Online com `avatarUrl` real (`OnlinePeer.avatarUrl`).
  - Expulsao instantanea via broadcast `member_revoked` + `postgres_changes` em `team_members` (`user_id=eq.${userId}`) + fallback 403/404, retornando ao `Meu Espaço` com toast.
  - Estado `emptyTeamDecisionTarget` disparando modal de arquivar/deletar quando nao restam outros participantes.

### Phase 4: Componentes UI (`UserAvatar`, TopNav, ShareWorkspaceModal, Modulos)
- `src/components/ui/UserAvatar.tsx`
- `src/components/sharing/ShareWorkspaceModal.tsx`: fluxo Criar Quadro de Equipe (nome + origem do zero/copia + areas) + gestao de membros com hierarquia, transferencia de propriedade, confirmacoes e decisao de quadro vazio (`EmptyTeamDecisionModal`).
- `src/components/layout/TopNav.tsx` e `src/components/CreativeLifeApp.tsx`: avatares de presenca reais `h-8 w-8`, seletor com `Meu Espaço` + `Quadros de equipe` + `Quadros salvos`, badge `Membro`, toast de revogacao instantanea e banner de quadro arquivado/leitura.
- `src/components/sharing/AssigneePicker.tsx`, `ItemActivityPanel.tsx`, `RecentActivityPopover.tsx`, `InviteAcceptView.tsx`, `WeekModule.tsx`, `ContentModule.tsx`, `HabitsModule.tsx`: aplicar `<UserAvatar />` e labels de cargos atualizados.

### Phase 5: Auditoria T2 (`critic` + `security-reviewer`) e `/verify-before-done`
- Auditoria paralela de seguranca (hierarquia, transferencia de propriedade, isolamento do espaco pessoal, expulsao, sanitizacao de `avatarUrl`) e UI/UX (diametro exato dos avatares, contraste dark/light, zero glow verde, modo solo limpo).
- Correcoes finais, registro T2 e validacao `tsc`, `lint` e `build`.
