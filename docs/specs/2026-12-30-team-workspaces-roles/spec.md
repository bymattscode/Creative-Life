# Spec: Quadros de Equipe Isolados, Fotos Reais, Hierarquia de Cargos e Revogacao Instantanea

- **Data:** 2026-12-30
- **Projeto:** Creative Life (Next.js 16 App Router + TypeScript + Tailwind CSS + Supabase)
- **Tier de autonomia:** T2 (novas tabelas RLS, hierarquia de permissoes, APIs de equipe, Realtime de expulsao instantanea e UI multi-modulo)

## 1. Principios e Regras Inegociaveis

1. **Isolamento absoluto do espaco individual:** `Meu Espaço` (`public.user_workspace`) nunca e compartilhado diretamente nem alterado por edicoes em quadros de equipe. Todo compartilhamento cria ou gerencia um **Quadro de Equipe** independente em `public.team_workspaces`.
2. **Fotos de perfil reais (`<UserAvatar />`):** `avatar_url` real sincronizada de Supabase Auth (`user_metadata.avatar_url` / `picture`) em `public.user_profiles` e resolvida no servidor com fallback seguro para iniciais. Sempre usa `rounded-full object-cover shrink-0` e `referrerPolicy="no-referrer"`.
3. **Hierarquia estrita:** `Proprietário (owner) > Administrador (admin) > Editor (editor) > Membro (member)`. Aplicada tanto na interface quanto nas APIs server-side e constraints SQL.
4. **Expulsao instantanea em tempo real:** ao revogar um membro, sua sessao sai automaticamente do quadro sem reload, retornando ao `Meu Espaço` com toast `"Seu acesso ao quadro [Nome] foi encerrado"`.
5. **Estetica limpa:** Obsidian Dark + Light Mode, vidro fosco `.app-modal-surface`, botoes verdes solidos sem glow neon (`shadow-none`), zero travessoes (`—`/`–`). Usuarios sem quadros de equipe continuam vendo a experiencia solo limpa.

## 2. Requisitos Funcionais

### 2.1 Fotos Reais e Avatar Online no TopNav
- Sincronizar `avatar_url` (validada HTTPS) em `public.user_profiles` no login/atualizacao de sessao (com fallback gracioso se coluna `42703` ainda nao existir antes da migration `0007`).
- Criar `src/components/ui/UserAvatar.tsx` com `referrerPolicy="no-referrer"`, fallback de iniciais em erro/ausencia e tamanho `nav` (`h-8 w-8`, 32px) exatamente igual aos botoes circulares vizinhos (`RecentActivityPopover`, tema Sol/Lua e avatar do perfil).
- No `TopNav.tsx`, avatares de Presenca Online usam `<UserAvatar size="nav" />` com ponto verde pulsante bem alinhado na borda inferior direita (`-bottom-0.5 -right-0.5`).
- Aplicar `<UserAvatar />` em `AssigneePicker`, `AssigneeBadges`, filtros por colaborador (`WeekModule`, `ContentModule`), `ItemActivityPanel`, `RecentActivityPopover`, `ShareWorkspaceModal` e `InviteAcceptView`.

### 2.2 Quadros de Equipe Isolados (`public.team_workspaces`)
- Ao criar quadro de equipe no modal:
  - **Nome do quadro** obrigatorio (1..80 chars).
  - **Origem dos dados** obrigatoria:
    1. `blank`: iniciar quadro do zero (estado limpo).
    2. `copy_personal`: copiar snapshot independente dos modulos selecionados do `user_workspace` do criador (removendo `googleEventId` para nao interferir no Google Agenda pessoal).
  - **Areas do quadro**: subconjunto nao-vazio de `week | content | goals | notes | habits | reading`.
- No Seletor de Espaco do `TopNav`:
  - `Meu Espaço` (sempre individual e privado).
  - Secao `Quadros de equipe` (quadros `active` com nome e cargo do usuario).
  - Secao discreta `Quadros salvos` (quadros `archived` preservados pelo proprietario, exibida apenas quando houver >= 1 quadro arquivado, com opcao de abrir em consulta, reativar ou deletar).

### 2.3 Hierarquia de Cargos e Transferencia de Propriedade
- `owner` (**Proprietário**): edita tudo, convida/remove qualquer membro, altera cargos (`admin`, `editor`, `member`), transfere propriedade para membro aceito (transferidor vira `admin` e destinatario vira `owner`), arquiva/reativa/deleta o quadro.
- `admin` (**Administrador**): edita tudo, convida pessoas, gera link de convite, altera cargos entre `editor` e `member` e remove `editor` ou `member`. Nao pode alterar/remover `owner` ou outros `admin`, nem transferir propriedade ou deletar/arquivar o quadro.
- `editor` (**Editor**): cria, edita, conclui tarefas/cards, escala responsaveis e comenta nos modulos liberados. Nao gerencia membros.
- `member` (**Membro**): somente visualizacao (modo leitura; substitui o rotulo antigo `Leitura`/`viewer`).

### 2.4 Confirmacao, Expulsao em Tempo Real e Modal de Quadro Vazio
- Dialogo de confirmacao obrigatorio (vidro fosco, sem `window.confirm`) antes de remover participante, transferir propriedade, sair do quadro, arquivar ou deletar quadro.
- Expulsao instantanea: ao remover um membro, revoga no banco e emite evento Realtime (broadcast `member_revoked` no canal do quadro + listener `postgres_changes` em `public.team_members` filtrado por `user_id=eq.${userId}` + fallback 403/404). O usuario removido volta imediatamente ao `Meu Espaço` com toast discreto `"Seu acesso ao quadro [Nome] foi encerrado"`.
- Quando nao restar nenhum outro participante aceito alem do Proprietario: exibir modal de decisao com 2 opcoes:
  1. **Manter quadro salvo** -> arquiva (`status = 'archived'`) em `Quadros salvos` preservando todo conteudo e historico.
  2. **Deletar quadro** -> exclui permanentemente o quadro da equipe (sem afetar `Meu Espaço`).

### 2.5 Seguranca e Banco de Dados
- Migration idempotente `supabase/migrations/0007_team_workspaces_and_roles.sql`: adiciona `avatar_url` em `user_profiles`, cria `team_workspaces`, `team_members` e `team_activity_log` com RLS forcada (`SELECT` para `authenticated`, escrita exclusiva via `service_role` nas APIs), constraints de cargo/modulos e inclusao em `supabase_realtime`.
- Todas as APIs `/api/teams/**` validam `verifySupabaseBearerUser`, `isSameOriginRequest`, rate limit, `Cache-Control: no-store`, zero `export const runtime`, isolamento de modulos, `activityHistory` append-only imutavel e `assignees` canonicos com `avatarUrl`.
