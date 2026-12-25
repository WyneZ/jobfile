function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

/** Read lazily so tests and scripts can set process.env first. */
export const config = {
  get port() { return Number(process.env.PORT ?? 3000); },
  get databaseUrl() { return required('DATABASE_URL'); },
  get databaseSsl() { return process.env.DATABASE_SSL === 'true'; },
  /** Optional PEM text. When set, the server certificate is verified too. */
  get databaseCa() { return process.env.DATABASE_CA?.replace(/\\n/g, '\n'); },
  get jwtSecret() {
    const secret = required('JWT_SECRET');
    if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
    return secret;
  },
  get corsOrigins() {
    return (process.env.CORS_ORIGIN ?? 'http://localhost:4200').split(',').map((o) => o.trim().replace(/\/$/, ''));
  },
  /** When set, signing up needs this code. When empty, anyone can sign up. */
  get inviteCode() { return process.env.INVITE_CODE ?? ''; },
  get storageDriver() { return process.env.STORAGE_DRIVER === 'supabase' ? 'supabase' : 'local'; },
  get localStorageDir() { return process.env.LOCAL_STORAGE_DIR ?? './storage-data'; },
  get supabaseUrl() { return required('SUPABASE_URL').replace(/\/$/, ''); },
  get supabaseKey() { return required('SUPABASE_SECRET_KEY'); },
  get supabaseBucket() { return process.env.SUPABASE_BUCKET ?? 'cvs'; },
};

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_USER_BYTES = 50 * 1024 * 1024;
export const FOLLOW_UP_DAYS = 7;
