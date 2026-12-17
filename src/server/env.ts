const buildEnv = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}) as Record<
  string,
  string | undefined
>;

export function readEnv(key: string, fallback = ''): string {
  const value = process.env[key] ?? buildEnv[key];
  return typeof value === 'string' ? value : fallback;
}

export interface AdminConfig {
  username: string;
  password: string;
  sessionSecret: string;
  cookieSecure: boolean;
  store: 'local' | 'github';
  githubToken: string;
  githubRepo: string;
  githubBranch: string;
}

export function getAdminConfig(): AdminConfig {
  return {
    username: readEnv('ADMIN_USERNAME', 'admin'),
    password: readEnv('ADMIN_PASSWORD'),
    sessionSecret: readEnv('ADMIN_SESSION_SECRET'),
    cookieSecure: readEnv('ADMIN_COOKIE_SECURE') === 'true',
    store: readEnv('ADMIN_STORE', 'local') === 'github' ? 'github' : 'local',
    githubToken: readEnv('GITHUB_TOKEN'),
    githubRepo: readEnv('GITHUB_REPO'),
    githubBranch: readEnv('GITHUB_BRANCH', 'main'),
  };
}

export function isAdminConfigured(): boolean {
  const config = getAdminConfig();
  return Boolean(config.password && config.sessionSecret);
}
