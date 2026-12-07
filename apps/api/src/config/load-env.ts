import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Loads apps/api/.env reliably regardless of the current working directory.
 * Node's built-in process.loadEnvFile() preserves any variables already set
 * in process.env and does not overwrite them.
 */
export function loadApiEnv(
  envPath = resolve(__dirname, '..', '..', '.env'),
): void {
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}
