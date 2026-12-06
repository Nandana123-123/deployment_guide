/**
 * Cognito USER_PASSWORD_AUTH for sandbox demo (synthetic data only).
 */

const POOL = import.meta.env.VITE_COGNITO_USER_POOL_ID as string;
const CLIENT = import.meta.env.VITE_COGNITO_CLIENT_ID as string;
const REGION = import.meta.env.VITE_COGNITO_REGION as string;

const STORAGE_KEY = "cspm_sandbox_tokens";

export type Tokens = {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  expiresAt: number;
};

type Stored = Tokens & { username: string };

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

export function loadSession(): Stored | null {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Stored;
    if (parsed.expiresAt < Date.now()) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  sessionStorage.removeItem(STORAGE_KEY);
}

export function getAccessToken(): string | null {
  return loadSession()?.idToken ?? null;
}

export async function signIn(username: string, password: string): Promise<void> {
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
}

export function poolConfigured(): boolean {
  return Boolean(POOL && CLIENT && REGION);
}