/**
 * Cognito USER_PASSWORD_AUTH for sandbox demo (synthetic data only).
 * Passwords are hashed by AWS Cognito — never sent to our Lambda except over TLS to Cognito.
 */

const POOL = import.meta.env.VITE_COGNITO_USER_POOL_ID as string;
const CLIENT = import.meta.env.VITE_COGNITO_CLIENT_ID as string;
const REGION = import.meta.env.VITE_COGNITO_REGION as string;

const STORAGE_KEY = "cspm_sandbox_tokens";
const ATTEMPTS_KEY = "cspm_login_attempts";
const CSRF_KEY = "cspm_csrf_token";
const API = import.meta.env.VITE_API_URL ?? "/api";

export type Tokens = {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  expiresAt: number;
};

type Stored = Tokens & { username: string };

type AttemptState = {
  failures: number;
  lockedUntil: number;
};

function cognitoTarget(): string {
  return `https://cognito-idp.${REGION}.amazonaws.com/`;
}

async function cognitoRpc<T>(target: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(cognitoTarget(), {
    method: "POST",
    headers: {
      "Content-Type": "application/x-amz-json-1.1",
      "X-Amz-Target": target,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as T & { __type?: string; message?: string };
  if (!res.ok) {
    const msg = (json as { message?: string }).message ?? res.statusText;
    throw new Error(msg);
  }
  return json;
}

function readAttempts(): AttemptState {
  const raw = sessionStorage.getItem(ATTEMPTS_KEY);
  if (!raw) return { failures: 0, lockedUntil: 0 };
  try {
    return JSON.parse(raw) as AttemptState;
  } catch {
    return { failures: 0, lockedUntil: 0 };
  }
}

function writeAttempts(state: AttemptState): void {
  sessionStorage.setItem(ATTEMPTS_KEY, JSON.stringify(state));
}

export function loginLockoutMessage(): string | null {
  const { lockedUntil } = readAttempts();
  if (lockedUntil > Date.now()) {
    const mins = Math.ceil((lockedUntil - Date.now()) / 60_000);
    return `Too many failed attempts. Try again in ${mins} minute(s).`;
  }
  return null;
}

function registerFailure(): void {
  const state = readAttempts();
  const failures = state.failures + 1;
  if (failures >= 5) {
    writeAttempts({ failures: 0, lockedUntil: Date.now() + 15 * 60_000 });
    return;
  }
  writeAttempts({ failures, lockedUntil: state.lockedUntil });
}

function clearFailures(): void {
  sessionStorage.removeItem(ATTEMPTS_KEY);
}

export function getCsrfToken(): string | null {
  return sessionStorage.getItem(CSRF_KEY);
}

/** Fetch CSRF token after login (session rotation equivalent for write APIs). */
export async function ensureCsrf(): Promise<void> {
  const token = getAccessToken();
  if (!token) return;
  const res = await fetch(`${API}/security/csrf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return;
  const data = (await res.json()) as { token?: string };
  if (data.token) sessionStorage.setItem(CSRF_KEY, data.token);
}

async function notifySessionEstablished(idToken: string): Promise<void> {
  const csrf = getCsrfToken();
  try {
    await fetch(`${API}/security/session-established`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
        ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      },
    });
  } catch {
    // Non-blocking
  }
}

export function loadSession(): Stored | null {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Stored;
    if (parsed.expiresAt < Date.now()) {
      sessionStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(CSRF_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(CSRF_KEY);
}

export function getAccessToken(): string | null {
  const session = loadSession();
  if (!session) return null;
  if (session.expiresAt - Date.now() < 5 * 60_000) {
    void refreshSession();
  }
  return session.idToken;
}

export async function refreshSession(): Promise<void> {
  const session = loadSession();
  if (!session?.refreshToken) return;
  const auth = await cognitoRpc<{
    AuthenticationResult: {
      AccessToken: string;
      IdToken: string;
      ExpiresIn: number;
    };
  }>("AWSCognitoIdentityProviderService.InitiateAuth", {
    AuthFlow: "REFRESH_TOKEN_AUTH",
    ClientId: CLIENT,
    AuthParameters: {
      REFRESH_TOKEN: session.refreshToken,
    },
  });
  const r = auth.AuthenticationResult;
  const stored: Stored = {
    ...session,
    accessToken: r.AccessToken,
    idToken: r.IdToken,
    expiresAt: Date.now() + r.ExpiresIn * 1000 - 60_000,
  };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  await ensureCsrf();
}

export async function signIn(username: string, password: string): Promise<void> {
  const lock = loginLockoutMessage();
  if (lock) throw new Error(lock);

  try {
    const auth = await cognitoRpc<{
      AuthenticationResult: {
        AccessToken: string;
        IdToken: string;
        RefreshToken: string;
        ExpiresIn: number;
      };
    }>("AWSCognitoIdentityProviderService.InitiateAuth", {
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: CLIENT,
      AuthParameters: {
        USERNAME: username,
        PASSWORD: password,
      },
    });
    const r = auth.AuthenticationResult;
    const stored: Stored = {
      username,
      accessToken: r.AccessToken,
      idToken: r.IdToken,
      refreshToken: r.RefreshToken,
      expiresAt: Date.now() + r.ExpiresIn * 1000 - 60_000,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    sessionStorage.removeItem(CSRF_KEY);
    clearFailures();
    await ensureCsrf();
    await notifySessionEstablished(r.IdToken);
  } catch (err) {
    registerFailure();
    throw err;
  }
}

/** Fresh USER_PASSWORD_AUTH for step-up (updates Cognito auth_time in the ID token). */
export async function stepUpSignIn(password: string): Promise<void> {
  const session = loadSession();
  if (!session?.username) throw new Error("Not signed in");
  await signIn(session.username, password);
}

export async function signOutEverywhere(): Promise<void> {
  const session = loadSession();
  if (session?.accessToken) {
    try {
      await cognitoRpc<unknown>("AWSCognitoIdentityProviderService.GlobalSignOut", {
        AccessToken: session.accessToken,
      });
    } catch {
      /* clear local anyway */
    }
  }
  clearSession();
}

export function poolConfigured(): boolean {
  return Boolean(POOL && CLIENT && REGION);
}