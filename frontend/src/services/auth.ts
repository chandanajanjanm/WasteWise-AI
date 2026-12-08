const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export interface AuthUser {
  id: number;
  email: string;
  username: string;
  created_at: string;
}

interface AuthResponse {
  user: AuthUser;
}

interface RegisterInput {
  email: string;
  username: string;
  password: string;
}

interface LoginInput {
  email: string;
  password: string;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const detail =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? (payload as { detail?: unknown }).detail
        : null;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((issue) => {
              if (typeof issue === "object" && issue !== null && "msg" in issue) {
                return String((issue as { msg: unknown }).msg);
              }
              return "Please check the submitted fields.";
            }).join(" ")
          : `Authentication request failed (${response.status}).`;
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export async function registerAccount(input: RegisterInput): Promise<AuthUser> {
  const response = await request<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return response.user;
}

export async function signIn(input: LoginInput): Promise<AuthUser> {
  const response = await request<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return response.user;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const response = await request<AuthResponse>("/auth/me");
    return response.user;
  } catch (error) {
    if (error instanceof Error && error.message === "Not signed in.") {
      return null;
    }
    if (error instanceof Error && error.message === "Session is invalid or expired.") {
      return null;
    }
    throw error;
  }
}

export async function signOut(): Promise<void> {
  await request<void>("/auth/logout", { method: "POST" });
}
