export interface ApiFieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly errors?: ApiFieldError[];
  public readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    opts?: { errors?: ApiFieldError[]; details?: Record<string, unknown> }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = opts?.errors;
    this.details = opts?.details;
  }
}

export interface StoredAuthSession<TUser = unknown> {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: TUser;
}

export interface ApiMeta {
  total?: number;
  page?: number;
  limit?: number;
  idempotentReplay?: boolean;
  summary?: unknown;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: ApiMeta;
  message?: string;
  code?: string;
  errors?: ApiFieldError[];
}

export const AUTH_STORAGE_KEY = 'new_amar_ams_auth_v1';

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
export const API_ORIGIN = RAW_BASE_URL.trim().replace(/\/$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_ORIGIN}/api/v1${normalized}`;
}

export function loadAuthSession<TUser = unknown>(): StoredAuthSession<TUser> | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuthSession<TUser>;
    if (!parsed.accessToken || !parsed.refreshToken) return null;
    if (parsed.expiresAt && Date.now() > parsed.expiresAt) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuthSession<TUser = unknown>(session: StoredAuthSession<TUser>): void {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export interface BackendHealthStatus {
  reachable: boolean;
  dbConnected: boolean;
  configuredBaseUrl: string;
}

export async function probeBackendHealth(timeoutMs = 3000): Promise<BackendHealthStatus> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(apiUrl('/health'), {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { reachable: false, dbConnected: false, configuredBaseUrl: API_ORIGIN };
    }
    const payload = (await res.json()) as { status?: string; database?: string; success?: boolean };
    const isHealthShape = typeof payload.database === 'string' || typeof payload.status === 'string';
    return {
      reachable: isHealthShape,
      dbConnected: payload.database === 'connected' || payload.success === true,
      configuredBaseUrl: API_ORIGIN,
    };
  } catch {
    return { reachable: false, dbConnected: false, configuredBaseUrl: API_ORIGIN };
  } finally {
    window.clearTimeout(timer);
  }
}

let inFlightRefresh: Promise<StoredAuthSession | null> | null = null;

async function refreshSessionOnce(): Promise<StoredAuthSession | null> {
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    const current = loadAuthSession();
    if (!current?.refreshToken) {
      clearAuthSession();
      return null;
    }

    try {
      const res = await fetch(apiUrl('/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        clearAuthSession();
        return null;
      }

      const json = (await res.json()) as ApiEnvelope<StoredAuthSession>;
      if (!json.success || !json.data?.accessToken) {
        clearAuthSession();
        return null;
      }

      saveAuthSession(json.data);
      return json.data;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; _retried?: boolean } = {}
): Promise<{ data: T; meta?: ApiMeta }> {
  const { skipAuth = false, _retried = false, headers, ...rest } = options;
  const session = skipAuth ? null : loadAuthSession();

  const mergedHeaders = new Headers(headers || {});
  if (!mergedHeaders.has('Accept')) mergedHeaders.set('Accept', 'application/json');
  if (rest.body && !(rest.body instanceof FormData) && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (!skipAuth && session?.accessToken) {
    mergedHeaders.set('Authorization', `Bearer ${session.accessToken}`);
  }

  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      ...rest,
      headers: mergedHeaders,
    });
  } catch (err) {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      err instanceof Error ? `Cannot reach backend server (${err.message})` : 'Cannot reach backend server'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(
      res.status || 502,
      'NON_JSON_RESPONSE',
      'Backend returned an unexpected non-JSON response. Check VITE_API_BASE_URL or server status.'
    );
  }

  const payload = (await res.json()) as ApiEnvelope<T> & { details?: Record<string, unknown> };

  if (res.status === 401 && !skipAuth && !_retried && path !== '/auth/login' && path !== '/auth/refresh') {
    const refreshed = await refreshSessionOnce();
    if (refreshed?.accessToken) {
      return apiRequest<T>(path, { ...options, _retried: true });
    }
  }

  if (!res.ok || !payload.success) {
    throw new ApiError(
      res.status,
      payload.code || 'API_ERROR',
      payload.message || `Request failed with status ${res.status}`,
      { errors: payload.errors, details: payload.details }
    );
  }

  return { data: payload.data, meta: payload.meta };
}

export async function fetchAllPages<T>(basePath: string, limit = 100): Promise<T[]> {
  const sep = basePath.includes('?') ? '&' : '?';
  const first = await apiRequest<T[]>(`${basePath}${sep}page=1&limit=${limit}`);
  const items = [...first.data];
  const total = first.meta?.total ?? items.length;
  const totalPages = Math.ceil(total / limit);

  for (let page = 2; page <= totalPages; page += 1) {
    const next = await apiRequest<T[]>(`${basePath}${sep}page=${page}&limit=${limit}`);
    items.push(...next.data);
  }
  return items;
}
