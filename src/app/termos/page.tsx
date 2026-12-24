import type { Metadata } from "next";
import {
  LEGAL_APP_NAME,
  LEGAL_CONTACT_EMAIL,
  LEGAL_OPERATOR_CITY,
  LEGAL_OPERATOR_NAME,
} from "@/config/legal";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description:
    "Regras de uso, propriedade de conteúdo, fase gratuita inicial e compromissos de transparência do Creative Life.",
};

export default function TermosPage() {
  return (
    <LegalPageShell
      activePath="/termos"
      eyebrow="Condições gerais"
      title="Termos de Uso"
      subtitle="Regras simples e transparentes para o uso do Creative Life no dia a dia."
    >
      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          1. Aceitação e acesso ao serviço
        </h2>
        <p>
          Ao criar uma conta ou utilizar o{" "}
          <strong className="text-[var(--text-primary)]">
            {LEGAL_APP_NAME}
          </strong>
          , operado por {LEGAL_OPERATOR_NAME} ({LEGAL_OPERATOR_CITY}), você
          concorda com estes Termos de Uso e com a nossa Política de Privacidade.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          2. Fase gratuita inicial e transparência sobre planos futuros
        </h2>
        <p>
          Atualmente, o {LEGAL_APP_NAME} opera em{" "}
          <strong className="text-[var(--text-primary)]">
            fase inicial gratuita
          </strong>
          , sem cobrança para criação de conta ou sincronização pessoal.
        </p>
        <p>
          Caso recursos pagos ou planos de assinatura sejam introduzidos no
          futuro, nos comprometemos a notificar todos os usuários com
          antecedência clara, garantindo que nenhuma cobrança aconteça sem
          contratação expressa e mantendo sua opção de exportar seus dados em
          JSON a qualquer momento.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          3. Propriedade e responsabilidade pelo conteúdo
        </h2>
        <p>
          Todo o conteúdo criado por você dentro do aplicativo (tarefas, hábitos,
          metas, livros, citações, notas e roteiros) pertence integralmente a
          você. Você é responsável pela veracidade, legalidade e segurança das
          informações que registra e por manter suas credenciais de acesso em
          sigilo.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          4. Uso aceitável
        </h2>
        <p>Não é permitido utilizar o serviço para:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Tentar burlar controles de autenticação, isolamento de contas ou
            limites técnicos da plataforma.
          </li>
          <li>
            Armazenar ou distribuir conteúdo ilícito, malicioso ou que viole
            direitos de terceiros.
          </li>
          <li>
            Realizar automações abusivas que degradem a estabilidade do serviço
            para outros usuários.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          5. Disponibilidade e recomendação de backup
        </h2>
        <p>
          Trabalhamos continuamente para manter o aplicativo estável, seguro e
          disponível. Ainda assim, como qualquer serviço digital em evolução,
          podem ocorrer janelas de manutenção ou instabilidades temporárias.
          Recomendamos utilizar periodicamente o botão{" "}
          <span className="text-[var(--text-primary)] font-medium">
            Exportar meus dados (.json)
          </span>{" "}
          em Minha conta e segurança para guardar cópias pessoais de backup.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
          6. Encerramento de conta e contato
        </h2>
        <p>
          Você pode encerrar sua conta e apagar seus dados definitivamente a
          qualquer momento nas configurações de conta. Dúvidas sobre estes
          Termos podem ser enviadas para{" "}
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
