# Spec: Compartilhamento Colaborativo por Area (Estilo Figma)

- **Data:** 2026-12-29
- **Projeto:** Creative Life (Next.js 16 App Router + TypeScript + Tailwind CSS + Supabase)
- **Tier de autonomia:** T2 (multi-modulo, novas APIs autenticadas, RLS/schema e sincronizacao em tempo real)

## 1. Objetivo

Permitir que o dono de um espaco no Creative Life compartilhe areas especificas do seu painel (Agenda, Conteudo, Metas, Notas, Habitos e Leituras) com colaboradores, com controle fino de permissao (`viewer` Leitura ou `editor` Edicao), convite por e-mail ou link (`/convite/[token]`), sincronizacao em tempo real, presenca online, historico de autoria e filtro de produtividade por colaborador no Mapa de Consistencia.

Usuarios que nao compartilham nem participam de nenhum espaco compartilhado devem manter exatamente a mesma experiencia pessoal limpa, sem nenhum elemento visual de equipe no painel alem do botao discreto `Compartilhar` na barra superior.

## 2. Schema real do Supabase (verificado em producao)

- `public.workspace_shares`: `id`, `owner_id`, `member_id`, `member_email`, `invite_token`, `role`, `allowed_modules`, `status`, `created_at`, `updated_at`
- `public.workspace_activity_log`: `id`, `workspace_owner_id`, `actor_id`, `actor_name`, `module`, `action`, `entity_title`, `created_at`
- `public.user_workspace`: `user_id`, `state`, `updated_at`
- `public.user_profiles`: `user_id`, `full_name`, `email`, `whatsapp`, `utm_source`, `created_at`, `updated_at`

Migration `supabase/migrations/0005_workspace_collaboration_rls.sql` documenta e assegura de forma idempotente as tabelas, indices, politicas RLS, grants (`authenticated`, `service_role`) e publicacao no `supabase_realtime`.

## 3. Requisitos funcionais e criterios de aceitacao

### 3.1 Modal Compartilhar (Estilo Figma)
- Botao discreto `Compartilhar` na barra superior (`TopNav`) para usuarios autenticados (oculto no modo sandbox/demo e quando visualizando espaco de terceiros).
- Modal `ShareWorkspaceModal` usando a superficie oficial de vidro fosco (`GlassModal` / `glass-surface rim-light rounded-2xl`, sem glow verde no topo, sem grid quadriculado, compativel com modos Escuro e Claro).
- Seletor de areas permitidas (chips/checkboxes): `Agenda` (`week`), `Conteudo` (`content`), `Metas` (`goals`), `Notas` (`notes`), `Habitos` (`habits`), `Leituras` (`reading`). Pelo menos 1 area obrigatoria.
- Seletor de permissao: `Pode visualizar (Leitura)` (`viewer`) ou `Pode editar (Edicao)` (`editor`).
- 2 fluxos de convite:
  1. Convidar por e-mail (cria registro `pending` vinculado ao `member_email` e gera link `/convite/[token]` pronto para copiar).
  2. Botao `Copiar link de convite` (cria registro `pending` aberto por link com token criptografico unico e copia `/convite/[token]` para a area de transferencia).
- Lista de colaboradores ativos e convites pendentes: exibe nome/e-mail, badges das areas permitidas, dropdown/seletor para alterar permissao (`Leitura` / `Edicao`) e botao para revogar acesso (`DELETE /api/shares/[id]`).

### 3.2 Rota de convite `/convite/[token]` e Seletor de Espaco
- Rota publica `/convite/[token]` em vidro fosco Obsidian + verde-limao.
- Exibe resumo seguro do convite (nome do proprietario, permissao e areas liberadas) sem vazar dados sensiveis.
- Se usuario nao estiver autenticado: salva redirecionamento seguro (`next=/convite/[token]`) e encaminha para login/cadastro (suportando e-mail/senha e Google OAuth), retornando automaticamente para `/convite/[token]` apos autenticar.
- Ao aceitar: chama `POST /api/shares/invite/[token]/accept`, vincula `member_id = auth.uid()` e `status = 'accepted'` de forma atomica (bloqueia auto-convite e valida correspondencia de e-mail quando `member_email` estiver preenchido), e redireciona para `/?workspace=[ownerId]` ja no espaco compartilhado.
- **Seletor de Espaco no header (`TopNav`)**: visivel SOMENTE quando o usuario possui pelo menos 1 espaco compartilhado (`sharedWithMe.length > 0`). Permite alternar entre `Meu Espaco` e `Espaco de [Nome]`.
- Ao entrar em um espaco compartilhado:
  - Apenas os modulos contidos em `allowed_modules` aparecem na navegacao desktop (`TopNav`) e mobile (`MobileDock`). Se o modulo ativo nao estiver permitido, alterna automaticamente para o primeiro modulo permitido.
  - Se `role === 'viewer'`: bloqueia criacao/edicao/exclusao no contexto e na API, e exibe badge discreta `Modo Leitura`.
  - Se `role === 'editor'`: permite editar somente os modulos autorizados, persistindo via API server-side com isolamento por modulo (`PUT /api/workspace/shared/[ownerId]`) e sincronizando em tempo real via Supabase Realtime (`postgres_changes` + Broadcast).

### 3.3 Presenca Online e Historico de Autoria
- **Presenca Online**: canal Supabase Realtime Presence (`workspace-collab:${ownerId}`) rastreando `{ userId, name, initials, activeModule }`. Quando houver mais de 1 pessoa no mesmo espaco (`onlinePeers.length > 0`), exibir avatares/iniciais no header com bolinha verde pulsante e tooltip `"Online em [Modulo]"`.
- **Autoria nos itens e log**:
  - Campos opcionais `updatedByName?: string` e `updatedAt?: string` em `TaskItem`, `Goal2027`, `ContentItem` (e `updatedByName?: string` em `NoteItem`), preservados em `local-storage-repo.ts`.
  - Ao criar, editar ou concluir tarefa, card de conteudo, meta, nota ou habito em espaco com colaboradores ativos, registrar em `public.workspace_activity_log` (`POST /api/workspace/activity`).
  - Exibir indicador discreto `Editado por [Nome]` nos cards de tarefas, conteudo, metas e notas SOMENTE quando o espaco possui colaboradores ativos e `updatedByName` existir.
  - Popover discreto `Atividade recente` no header exibindo quem fez o que e quando, visivel SOMENTE quando o espaco possui colaboradores ativos.

### 3.4 Filtro de Produtividade por Colaborador no Heatmap
- No card `Mapa de Consistencia` (`HabitsModule.tsx`), exibir filtro compacto de perfil (`Todos`, `Voce`, e cada colaborador aceito) SOMENTE quando o espaco possui colaboradores ativos.
- Ao selecionar `Voce` ou um colaborador especifico, recalcular intensidade dos quadrados de 365 dias, tooltip e metricas (Sequencia, Recorde, Media anual) usando as acoes registradas em `workspace_activity_log` daquele perfil.

### 3.5 Seguranca e Isolamento
- Todas as rotas `/api/shares/**` e `/api/workspace/**` validam sessao via `verifySupabaseBearerUser`, origem via `isSameOriginRequest` (mutacoes), rate limit via `consumePushRateLimit`, respostas `Cache-Control: no-store` e nenhum `export const runtime`.
- Isolamento server-side por `allowed_modules`: colaboradores nunca recebem nem podem gravar campos de modulos nao autorizados no JSONB `user_workspace.state`.
- Validacao estrita de redirecionamento `next` (apenas `/^\/convite\/[A-Za-z0-9_-]{8,128}$/`) para evitar Open Redirect.
- Exclusao de conta (`DELETE /api/account/delete`) limpa registros de `workspace_shares` e `workspace_activity_log`.
