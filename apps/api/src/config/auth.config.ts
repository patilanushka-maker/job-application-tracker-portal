export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresIn: string;
}

const MIN_JWT_SECRET_BYTES = 32;
const MIN_DISTINCT_CHARACTERS = 8;
const PLACEHOLDER_PATTERNS = [
  'replace-with',
  'changeme',
  'placeholder',
  'your-secret',
  'your_secret',
  'default-secret',
  'example-secret',
];

/**
 * Reads and validates JWT configuration from environment variables.
 * Never returns a hardcoded fallback and never includes the secret value in error messages.
 */
export function getAuthConfig(
  env: NodeJS.ProcessEnv = process.env,
): AuthConfig {
  const rawSecret = env.JWT_SECRET?.trim();

  if (!rawSecret) {
    throw new Error(
      'JWT_SECRET is missing. Set a strong random secret (at least 32 bytes) in apps/api/.env.',
    );
  }

  const lower = rawSecret.toLowerCase();
  if (PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern))) {
    throw new Error(
      'JWT_SECRET is still set to a placeholder value. Replace it with a strong random secret in apps/api/.env.',
    );
  }

  if (Buffer.byteLength(rawSecret, 'utf8') < MIN_JWT_SECRET_BYTES) {
    throw new Error(
      `JWT_SECRET is too weak. Provide at least ${MIN_JWT_SECRET_BYTES} bytes of strong random secret material.`,
    );
  }

  if (new Set(rawSecret).size < MIN_DISTINCT_CHARACTERS) {
    throw new Error(
      'JWT_SECRET is too weak (low character diversity). Provide strong random secret material.',
    );
  }

  const rawExpiresIn = env.JWT_EXPIRES_IN?.trim();
  const jwtExpiresIn =
    rawExpiresIn && rawExpiresIn.length > 0 ? rawExpiresIn : '1d';

  return {
    jwtSecret: rawSecret,
    jwtExpiresIn,
  };
}
