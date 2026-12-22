import type { AppState } from "./types";

/**
 * Decoupled persistence contract for Creative Life.
 *
 * Today this is fulfilled by `LocalStorageRepository` for local-first instant UX.
 * To migrate to Supabase Auth + Postgres in a future phase:
 *   1. Implement `SupabaseRepository implements CreativeLifeRepository`
 *      using authenticated `user.id` and normalized tables (or JSONB state snapshot).
 *   2. Swap the exported singleton in `src/lib/storage/index.ts`.
 *   3. Zero UI component refactors required.
 */
export interface CreativeLifeRepository {
  loadState(): Promise<AppState | null>;
  saveState(state: AppState): Promise<void>;
  resetState(): Promise<AppState>;
  loadDemoState(referenceDate?: Date): Promise<AppState>;
  exportJson(state: AppState): string;
  importJson(rawJson: string): Promise<AppState>;
}
