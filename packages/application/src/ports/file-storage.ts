export interface FileStorage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /** Borra el archivo. Si no existe, no hace nada. */
  delete(key: string): Promise<void>;
}
