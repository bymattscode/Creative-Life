# Spec: Responsaveis por Tarefa/Conteudo e Painel de Atividade & Comentarios

- **Data:** 2026-12-30
- **Projeto:** Creative Life (Next.js 16 App Router + TypeScript + Tailwind CSS + Supabase)
- **Tier de autonomia:** T2 (multi-modulo, extensao de schema/API colaborativa, UI de 2 colunas e sincronizacao Realtime)

## 1. Regra de Ouro: Somente Quando Compartilhado (`isCollaborativeSpace`)

- Helper/flag explicita no `CreativeLifeContext`: `isCollaborativeSpace` e `true` **somente** quando o espaco atual possui pelo menos 1 colaborador aceito (`status = 'accepted'`) OU quando o usuario esta visualizando um espaco compartilhado de outra pessoa (sempre `false` em modo sandbox/demo e para usuarios solo).
- Quando `isCollaborativeSpace === false` (usuario solo):
  - Modal de tarefa e modal de conteudo permanecem identicos ao original (1 coluna, `max-w-xl` / `max-w-2xl`, sem seletor de responsavel, sem painel/abas de atividade e comentarios).
  - Agenda e Kanban permanecem sem filtro de responsavel, sem chips de responsavel e sem `Editado por`.
- Quando `isCollaborativeSpace === true`:
  - Todos os recursos abaixo ficam ativos **tanto na visao do dono quanto na visao dos colaboradores** (com permissoes respeitando `owner`/`editor` vs `viewer` em Modo Leitura).

## 2. Requisitos Funcionais

### 2.1 Responsaveis (`assignees`) em Tarefas e Pecas de Conteudo
- Tipos adicionados em `TaskItem` e `ContentItem`:
  - `assignees?: CollaborativeAssignee[]` (`{ id: string; name: string }`)
  - `activityHistory?: ItemActivityEntry[]` (`{ id: string; actorId: string; actorName: string; entryType: "log" | "comment"; message: string; createdAt: string }`)
- Lista de participantes por modulo (`getParticipantsForModule(moduleId)`):
  - Disponivel para o dono e para colaboradores (via `GET /api/shares` retornando `participants` filtrados pela intersecao de `allowed_modules` para nao vazar colaboradores de areas privadas).
- Dentro do modal de Nova/Editar Tarefa (`WeekModule`) e Novo/Editar Conteudo (`ContentModule`) quando `isCollaborativeSpace === true`:
  - Campo **Responsável** com chips selecionaveis (iniciais + nome) permitindo escalar/remover 1 ou mais participantes em 1 clique.
- Na lista da Agenda (`WeekModule`: Hoje, Proximas entregas, Semana, Backlog, Mes) e nos cards do Kanban (`ContentModule`) quando `isCollaborativeSpace === true`:
  - Exibir responsavel(is) escalado(s) discretamente ao lado da etiqueta (pill limpa com inicial + primeiro nome, ate 2 + `+N`).
  - Exibir `Editado por [Nome]` de forma consistente tanto para o dono quanto para convidados.
- Filtro rapido por responsavel na Agenda (`WeekModule`) quando `isCollaborativeSpace === true`:
  - Pilulas compactas `Todos` | `Meus` | cada participante autorizado no modulo `week`, filtrando todas as visoes da Agenda.

### 2.2 Painel de Atividade & Comentarios no Modal (Estilo Trello, Mais Limpo)
- Componente reutilizavel `src/components/sharing/ItemActivityPanel.tsx`, exibido quando `isCollaborativeSpace === true` e o item ja existe (edicao/visualizacao):
  - **Desktop (`lg:`):** modal expande para `max-w-4xl` em 2 colunas equilibradas (Esquerda: formulario; Direita: `Atividade e comentários`).
  - **Mobile (`< lg`):** 2 abas limpas no topo do corpo (`Detalhes` | `Atividade` com contador).
  - **Conteudo do painel:**
    1. Composer compacto `"Escrever um comentário..."` + botao enviar verde-limao `rounded-full` sem glow (habilitado para dono e editores; aviso discreto de leitura para `viewer`).
    2. Linha do tempo cronologica (mais recente no topo) especifica daquele item, exibindo avatar/iniciais, nome em negrito, acao legivel ou texto do comentario e data/hora formatada.
    3. Toggle discreto `Mostrar detalhes` / `Só comentários`.
- Em Modo Leitura (`viewer`), clicar em uma tarefa ou peca de conteudo abre o modal em modo somente leitura para inspecionar detalhes, responsaveis, comentarios e historico (com campos desabilitados e rodape apenas com `Fechar`).

### 2.3 Persistencia, Realtime e Logs Estruturados
- Persistencia hibrida para funcionamento imediato e em tempo real:
  - `assignees` e `activityHistory` salvos nos itens em `user_workspace.state` (sincronizados ao vivo pelo canal Realtime rotacionavel existente e isolados por modulo no servidor em `pickAllowedWorkspaceState` / `mergeAllowedWorkspaceState`).
  - Eventos tambem enviados para `public.workspace_activity_log` com `entity_id`, `entry_type` (`'log' | 'comment'`) e `details` (com fallback transparente caso a migration `0006` ainda nao tenha sido aplicada no banco).
- Eventos automaticos legiveis registrados no item:
  - Criacao (`criou esta tarefa` / `criou esta peça`)
  - Responsavel (`escalou [Nome] como responsável` / `removeu [Nome] dos responsáveis`)
  - Status/estagio (`concluiu esta tarefa` / `reabriu esta tarefa` / `moveu para [Estágio]`)
  - Edicao de campos (`alterou a data de entrega`, `alterou o horário`, `atualizou a descrição`, `atualizou o checklist`, `atualizou o roteiro`)
  - Comentario enviado (`entryType: "comment"`)
- Migration SQL idempotente em `supabase/migrations/0006_task_assignees_and_activity.sql`.

## 3. Estetica e Seguranca
- Base de modal `.app-modal-surface` e `.app-modal-backdrop` em vidro fosco, zero glow neon nos botoes verdes (`shadow-none`), suporte completo a Modos Escuro e Claro, contraste WCAG AA e zero travessoes (`—`/`–`).
- Sanitizacao de `assignees` e `activityHistory` no `migrateState` e na API `PUT /api/workspace/shared/[ownerId]` (tetos de itens e caracteres, anti-prototype-pollution).
- Privacidade de participantes: colaborador em `["content"]` nunca recebe nomes/IDs de colaboradores exclusivos de modulos privados.
