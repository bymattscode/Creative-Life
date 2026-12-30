# Plan: Responsaveis por Tarefa/Conteudo e Painel de Atividade & Comentarios

## Scope
Adicionar suporte colaborativo a responsaveis (`assignees`), filtro por responsavel na Agenda e painel de atividade e comentarios dentro dos modais de Tarefa e Conteudo (exclusivo quando `isCollaborativeSpace === true`), mantendo modo solo 100% intacto.

## Phases

### Phase 1: Schema, Tipos, Sanitizacao e APIs
- `supabase/migrations/0006_task_assignees_and_activity.sql`: colunas opcionais idempotentes `entity_id`, `entry_type`, `details` + indice `(workspace_owner_id, entity_id, created_at desc)` em `public.workspace_activity_log`.
- `src/lib/storage/types.ts` e `src/lib/storage/local-storage-repo.ts`: `CollaborativeAssignee`, `ItemActivityEntry`, campos `assignees` e `activityHistory` em `TaskItem` e `ContentItem` + sanitizacao no `migrateState`.
- `src/lib/collaboration/types.ts`, `src/lib/collaboration/server.ts`, `src/app/api/shares/route.ts`, `src/app/api/workspace/activity/route.ts` e `src/app/api/workspace/shared/[ownerId]/route.ts`:
  - `WorkspaceParticipant` em `GET /api/shares` (filtrado por intersecao de `allowed_modules` para colaboradores).
  - Suporte a `entityId`, `entryType`, `details` em `/api/workspace/activity` com fallback gracioso em caso de coluna `42703` ausente antes de rodar `0006`.
  - Validacao/sanitizacao de `assignees` e `activityHistory` em `PUT /api/workspace/shared/[ownerId]`.

### Phase 2: Contexto e Hook Colaborativo
- `src/hooks/useWorkspaceCollaboration.ts` e `src/context/CreativeLifeContext.tsx`:
  - Flag explicita `isCollaborativeSpace` + `getParticipantsForModule(moduleId)`.
  - Diffing estruturado de logs em `addTask`, `updateTask`, `toggleTask`, `addContentItem`, `updateContentItem`, `moveContentStage` + novos metodos `addTaskComment` e `addContentComment`.

### Phase 3: UI Colaborativa (`ItemActivityPanel`, `WeekModule`, `ContentModule`)
- `src/components/sharing/ItemActivityPanel.tsx`: timeline cronologica filtrada por item, composer de comentarios e toggle `Mostrar detalhes` / `Só comentários`.
- `src/components/modules/WeekModule.tsx`: seletor de responsavel no modal, layout 2 colunas desktop (`max-w-4xl`) / 2 abas mobile (`Detalhes` | `Atividade`) na edicao/inspecao, modo leitura navegavel no modal, pills de responsavel e `Editado por` nos cards e filtro compacto `Todos | Meus | [Participante]`.
- `src/components/modules/ContentModule.tsx`: seletor de responsavel no modal, layout 2 colunas desktop / 2 abas mobile com `ItemActivityPanel`, modo leitura navegavel no modal, pills de responsavel e `Editado por` nos cards do Kanban.

### Phase 4: Auditoria T2 (`critic` + `security-reviewer`) e `/verify-before-done`
- Auditoria paralela de seguranca (privacidade de participantes, limites de payload, modo leitura) e UI/UX (modo solo intacto, responsividade 2 colunas/abas, contraste dark/light, zero glow verde).
- Correcao de achados, registro do gate T2 e validacao `npx tsc --noEmit`, `npm run lint` e `npm run build`.
