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
      subtitle="Explicamos de forma clara e direta quais dados coletamos, onde eles ficam armazenados e como você exerce total controle sobre sua conta."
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
          3. Armazenamento, segurança e isolamento de dados
        </h2>
        <p>
          Quando você cria uma conta, seus dados são armazenados com criptografia
          em trânsito (HTTPS) na infraestrutura{" "}
          <strong className="text-[var(--text-primary)]">Supabase</strong>{" "}
          (PostgreSQL com políticas de Row Level Security que isolam cada
          workspace estritamente ao seu identificador de usuário autenticado).
        </p>
        <p>
          Para oferecer carregamento instantâneo e suporte offline como PWA, uma
          cópia em cache local é mantida no navegador do seu dispositivo e limpa
          automaticamente quando você sai da conta ou exclui seus dados.
        </p>
        <p>
          Os provedores de infraestrutura utilizados (Supabase, Vercel e Google,
          quando você escolhe login social) podem processar dados em servidores
          localizados fora do Brasil, realizando transferência internacional de
          dados nos termos do Art. 33 da LGPD, sempre sob criptografia em
          trânsito e salvaguardas técnicas e contratuais de segurança.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          4. Zero venda de dados para terceiros
        </h2>
        <p>
          Não vendemos, alugamos nem compartilhamos seus dados pessoais ou o
          conteúdo das suas notas, hábitos e metas com anunciantes ou corretores
          de dados. O compartilhamento técnico ocorre exclusivamente com os
          provedores de infraestrutura indispensáveis para hospedagem e
          autenticação (como Supabase, Vercel e Google OAuth, quando escolhido
          por você).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          5. Seus direitos como titular (Art. 18 da LGPD)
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
              Minha conta e segurança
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
          6. Contato de Privacidade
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
