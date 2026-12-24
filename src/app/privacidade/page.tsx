import type { Metadata } from "next";
import {
  LEGAL_APP_NAME,
  LEGAL_CONTACT_EMAIL,
  LEGAL_OPERATOR_CITY,
  LEGAL_OPERATOR_NAME,
} from "@/config/legal";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Política de Privacidade",
  description:
    "Como o Creative Life coleta, armazena, protege e permite gerenciar seus dados pessoais em conformidade com a LGPD.",
};

export default function PrivacidadePage() {
  return (
    <LegalPageShell
      activePath="/privacidade"
      eyebrow="LGPD · Transparência"
      title="Política de Privacidade"
      subtitle="Explicamos de forma clara e direta quais dados coletamos, sob quais bases legais tratamos suas informações e como você exerce total controle sobre sua conta."
    >
      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          1. Quem opera o {LEGAL_APP_NAME}
        </h2>
        <p>
          O {LEGAL_APP_NAME} é um sistema operacional pessoal operado por{" "}
          <strong className="text-[var(--text-primary)]">
            {LEGAL_OPERATOR_NAME}
          </strong>{" "}
          ({LEGAL_OPERATOR_CITY}). Para qualquer solicitação relacionada à Lei
          Geral de Proteção de Dados (Lei nº 13.709/2018, LGPD), entre em
          contato pelo e-mail{" "}
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}`}
            className="underline underline-offset-2 text-[var(--text-primary)] hover:text-[var(--accent-lime-text)]"
          >
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          2. Dados estritamente essenciais coletados
        </h2>
        <p>
          Coletamos apenas o necessário para autenticar seu acesso e sincronizar
          seu espaço pessoal:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-[var(--text-primary)]">
              Dados de conta:
            </strong>{" "}
            nome de exibição, endereço de e-mail e foto de perfil do Google
            (quando você opta por entrar com Google).
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Conteúdo criado por você:
            </strong>{" "}
            tarefas da Agenda, hábitos e registros diários, metas de 2027,
            leituras e citações, notas pessoais e itens do Estúdio de Conteúdo.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Preferências locais:
            </strong>{" "}
            tema claro/escuro e escolha de consentimento de cookies.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          3. Bases legais para o tratamento (Art. 7º da LGPD)
        </h2>
        <p>
          Tratamos seus dados pessoais estritamente com respaldo nas seguintes
          hipóteses legais previstas na LGPD:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-[var(--text-primary)]">
              Execução de contrato ou serviço solicitado (Art. 7º, V):
            </strong>{" "}
            criação da conta, autenticação, salvamento e sincronização do seu
            workspace entre dispositivos.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Consentimento do titular (Art. 7º, I):
            </strong>{" "}
            uso de cookies opcionais de métricas, ativados somente mediante sua
            autorização explícita.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Cumprimento de obrigação legal ou regulatória (Art. 7º, II):
            </strong>{" "}
            quando aplicável para atender exigências legais ou ordens de
            autoridades competentes.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          4. Operadores, subprocessadores e transferência internacional
        </h2>
        <p>
          Não vendemos, alugamos nem compartilhamos seus dados com anunciantes
          ou corretores de dados. Contamos exclusivamente com provedores de
          infraestrutura essenciais:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-[var(--text-primary)]">Supabase:</strong>{" "}
            autenticação e banco de dados PostgreSQL com criptografia em
            trânsito (HTTPS) e isolamento estrito por usuário via Row Level
            Security (RLS).
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Vercel:</strong>{" "}
            hospedagem segura da aplicação web e entrega de ativos estáticos.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Google OAuth:
            </strong>{" "}
            utilizado somente quando você escolhe entrar com sua conta Google.
          </li>
        </ul>
        <p>
          Esses subprocessadores podem processar dados em servidores localizados
          fora do Brasil, realizando transferência internacional nos termos do
          Art. 33 da LGPD, sob padrões internacionais de segurança e salvaguardas
          técnicas e contratuais. Uma cópia em cache local também é mantida no
          seu navegador para carregamento rápido e suporte PWA, sendo removida
          automaticamente ao sair da conta ou excluir seus dados.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          5. Retenção e exclusão de dados
        </h2>
        <p>
          Seus dados permanecem ativos apenas enquanto sua conta existir no{" "}
          {LEGAL_APP_NAME}. Quando você solicita a exclusão definitiva em{" "}
          <span className="text-[var(--text-primary)] font-medium">
            Minha conta e segurança
          </span>
          , seus registros são removidos imediatamente da tabela principal e do
          cache local do navegador, sendo eliminados definitivamente de backups
          temporários da infraestrutura em até 30 dias.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          6. Seus direitos como titular (Art. 18 da LGPD)
        </h2>
        <p>
          A qualquer momento, você pode exercer seus direitos diretamente dentro
          do aplicativo ou pelo e-mail de privacidade:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-[var(--text-primary)]">
              Acesso e correção:
            </strong>{" "}
            edite seu nome de exibição, senha e qualquer registro diretamente no
            painel.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Portabilidade e backup:
            </strong>{" "}
            baixe uma cópia completa dos seus dados em formato JSON em{" "}
            <span className="text-[var(--text-primary)] font-medium">
              Minha conta e segurança &gt; Exportar meus dados (JSON)
            </span>
            .
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Exclusão definitiva:
            </strong>{" "}
            apague permanentemente sua conta e todos os registros do workspace em{" "}
            <span className="text-[var(--text-primary)] font-medium">
              Minha conta e segurança &gt; Excluir minha conta e todos os dados
            </span>
            .
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">
              Revogação de consentimento:
            </strong>{" "}
            altere suas preferências de cookies quando desejar.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          7. Notificação de incidentes de segurança (Art. 48 da LGPD)
        </h2>
        <p>
          Em caso de incidente de segurança relevante que possa acarretar risco
          ou dano aos titulares, comprometemo-nos a comunicar os usuários
          afetados por e-mail e a Autoridade Nacional de Proteção de Dados
          (ANPD), quando aplicável, com transparência sobre as medidas adotadas.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          8. Contato de Privacidade
        </h2>
        <p>
          Em caso de dúvidas, pedidos de exclusão assistida ou esclarecimentos
          sobre tratamento de dados, escreva para{" "}
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}`}
            className="underline underline-offset-2 text-[var(--text-primary)] hover:text-[var(--accent-lime-text)]"
          >
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
