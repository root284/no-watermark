type Env = Record<string, string | undefined>;

/**
 * Optional shared-password gate. Disabled unless APP_PASSWORD is set.
 * When enabled, requests must send the matching value in the x-app-password header.
 */
export function checkAuth(req: Request, env: Env = process.env): boolean {
  const expected = env.APP_PASSWORD;
  if (!expected) return true; // gate disabled
  return req.headers.get("x-app-password") === expected;
}

/** Whether the password gate is currently active. */
export function authEnabled(env: Env = process.env): boolean {
  return Boolean(env.APP_PASSWORD);
}
