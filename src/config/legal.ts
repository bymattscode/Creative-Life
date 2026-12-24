/**
 * Centralized legal & LGPD identification for Creative Life.
 *
 * When formalizing as a legal entity (MEI / LTDA), replace LEGAL_OPERATOR_NAME
 * with the company Razao Social and add the CNPJ line here. Never add CPF or
 * residential address to this public client-visible config.
 */
export const LEGAL_APP_NAME = "Creative Life";
export const LEGAL_OPERATOR_NAME = "Mateus Santos";
export const LEGAL_OPERATOR_CITY = "Brasília/DF";
export const LEGAL_CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL?.trim() ||
  "ccreativematthews@gmail.com";
export const LEGAL_LAST_UPDATED = "24 de dezembro de 2026";
