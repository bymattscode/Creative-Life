import { LocalStorageRepository } from "./local-storage-repo";
import type { CreativeLifeRepository } from "./repository";

/**
 * Default persistence singleton.
 * Swap `new LocalStorageRepository()` with `new SupabaseRepository()` in Phase 2
 * to enable cloud multi-device sync without modifying UI code.
 */
export const storageRepository: CreativeLifeRepository =
  new LocalStorageRepository();

export * from "./types";
export * from "./repository";
export * from "./demo-data";
export * from "./local-storage-repo";
export * from "./supabase-sync";
