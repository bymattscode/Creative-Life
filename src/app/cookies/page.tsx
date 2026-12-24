import type { Metadata } from "next";
import { LEGAL_APP_NAME } from "@/config/legal";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { ManageCookiesButton } from "@/components/legal/ManageCookiesButton";

export const metadata: Metadata = {
  title: "Política de Cookies",
  description:
    "Detalhamento de cookies e armazenamento local essenciais vs opcionais no Creative Life.",
};

export default function CookiesPage() {
  return (
    <LegalPageShell
      activePath="/cookies"
      eyebrow="Privacidade & Armazenamento"
      title="Política de Cookies"
      subtitle="Entenda exatamente o que o Creative Life salva no seu navegador e gerencie sua escolha de consentimento a qualquer momento."
    >
      <ManageCookiesButton />

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          1. Estritamente essenciais (sempre ativos)
        </h2>
        <p>
          Estes itens são tecnicamente indispensáveis para que o{" "}
          {LEGAL_APP_NAME} funcione com segurança e velocidade. Eles não servem
          para publicidade nem rastreiam sua navegação em outros sites:
        </p>
        <div className="space-y-2.5">
          {[
            {
              name: "Sessão Supabase Auth",
              purpose:
                "Mantém você autenticado com segurança entre recarregamentos e protege o retorno do login via Google (OAuth PKCE).",
            },
            {
              name: "creative-life:theme",
              purpose:
                "Guarda sua preferência visual entre Modo Escuro e Modo Claro.",
            },
            {
              name: "cl_cookie_consent",
              purpose:
                "Registra sua escolha no banner de privacidade para não exibir o aviso repetidamente.",
            },
            {
              name: "Cache local de workspace e PWA",
              purpose:
                "Acelera a abertura do aplicativo, isola o cache por conta autenticada e permite funcionamento offline básico.",
            },
          ].map((entry) => (
            <div
              key={entry.name}
              className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4"
            >
              <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {entry.name}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {entry.purpose}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          2. Não essenciais (opcionais e desativados por padrão)
        </h2>
        <p>
          Cookies e métricas de análise de produto (Analytics) permanecem{" "}
          <strong className="text-[var(--text-primary)]">
            desativados por padrão
          </strong>
          . Nenhum script de rastreamento ou telemetria de terceiros é carregado
          sem o seu consentimento explícito registrado em{" "}
          <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]">
            cl_cookie_consent
          </code>
          .
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          3. Como alterar ou limpar no navegador
        </h2>
        <p>
          Você pode revisar sua decisão a qualquer momento usando o botão{" "}
          <span className="text-[var(--text-primary)] font-medium">
            Abrir preferências
          </span>{" "}
          acima, pelo rodapé da página inicial ou limpando os dados do site nas
          configurações do seu navegador.
        </p>
      </section>
    </LegalPageShell>
  );
}
