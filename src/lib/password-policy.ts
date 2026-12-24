export const MAX_PASSWORD_BYTES = 72;

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const UNSAFE_NAME_CHARS_RE =
  /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;

export type PasswordRuleId =
  | "minLength"
  | "hasUpper"
  | "hasLower"
  | "hasNumber"
  | "hasSpecial";

export type PasswordStrengthLevel = "empty" | "weak" | "medium" | "strong";

export interface PasswordRuleResult {
  id: PasswordRuleId;
  label: string;
  met: boolean;
}

export interface PasswordStrengthEvaluation {
  rules: PasswordRuleResult[];
  metCount: number;
  percent: number;
  level: PasswordStrengthLevel;
  withinMaxBytes: boolean;
  hasNoControlChars: boolean;
  isStrong: boolean;
}

export const PASSWORD_POLICY_ERROR =
  "A senha precisa atender a todos os critérios: 8+ caracteres (máximo 72 bytes), letra maiúscula, minúscula, número e caractere especial.";

export function sanitizeDisplayName(raw: string): string {
  return raw.replace(UNSAFE_NAME_CHARS_RE, "").replace(/\s+/g, " ").trim();
}

export function evaluatePasswordStrength(
  password: string
): PasswordStrengthEvaluation {
  const hasNoControlChars = !CONTROL_CHAR_RE.test(password);
  const byteLength = new TextEncoder().encode(password).length;
  const withinMaxBytes = byteLength <= MAX_PASSWORD_BYTES;

  const rules: PasswordRuleResult[] = [
    {
      id: "minLength",
      label: "Mínimo de 8 caracteres",
      met: password.length >= 8,
    },
    {
      id: "hasUpper",
      label: "1 letra maiúscula",
      met: /[A-Z]/.test(password),
    },
    {
      id: "hasLower",
      label: "1 letra minúscula",
      met: /[a-z]/.test(password),
    },
    {
      id: "hasNumber",
      label: "1 número",
      met: /[0-9]/.test(password),
    },
    {
      id: "hasSpecial",
      label: "1 caractere especial",
      met: /[^A-Za-z0-9\s]/.test(password) && hasNoControlChars,
    },
  ];

  const metCount = rules.reduce((acc, rule) => acc + (rule.met ? 1 : 0), 0);
  const percent = Math.round((metCount / rules.length) * 100);
  const isStrong =
    metCount === rules.length && withinMaxBytes && hasNoControlChars;

  let level: PasswordStrengthLevel = "empty";
  if (password.length > 0) {
    if (isStrong) {
      level = "strong";
    } else if (metCount <= 2) {
      level = "weak";
    } else {
      level = "medium";
    }
  }

  return {
    rules,
    metCount,
    percent,
    level,
    withinMaxBytes,
    hasNoControlChars,
    isStrong,
  };
}
