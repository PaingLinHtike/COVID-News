export class ApiError extends Error {
  status: number;
  field?: string;
  constructor(message: string, status = 0, field?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Kept independent of React Native so the failure paths can be regression-tested.
export function createHttpClient(baseUrl: string) {
  let token: string | null = null;
  let onUnauthorized: ((message?: string) => void) | undefined;
  return {
    setSession(next: string | null, expired?: (message?: string) => void) {
      token = next;
      onUnauthorized = expired;
    },
    async request(path: string, options: RequestInit = {}, timeoutMs = 20_000): Promise<unknown> {
      const controller = new AbortController();
      const requestToken = token;
      const abort = () => controller.abort();
      options.signal?.addEventListener('abort', abort, { once: true });
      if (options.signal?.aborted) abort();
      const timer = setTimeout(abort, timeoutMs);
      try {
        const response = await fetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
          ...options,
          headers: {
            Accept: 'application/json', 'Content-Type': 'application/json',
            ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
            ...options.headers,
          },
          signal: controller.signal,
        });
        const raw = await response.text();
        let payload: unknown;
        try { payload = JSON.parse(raw); } catch {
          throw new ApiError('The server returned an unreadable response. Please retry. Check server logs if this continues.', response.status);
        }
        if (!response.ok) {
          const validationEntries = isRecord(payload) && isRecord(payload.errors) ? Object.entries(payload.errors) : [];
          const firstValidation = validationEntries
            .map(([field, values]) => ({ field, detail: Array.isArray(values) ? values.find((value) => typeof value === 'string') : values }))
            .find((entry) => typeof entry.detail === 'string');
          const detail = firstValidation?.detail;
          const fallback = response.status === 401 ? 'Your session has expired. Please sign in again.' : 'The service is unavailable. Please try again.';
          const serverMessage = isRecord(payload) && typeof payload.message === 'string' && payload.message !== 'Unauthenticated.' ? payload.message : fallback;
          const message = typeof detail === 'string' ? detail : serverMessage;
          if (response.status === 401 && requestToken && requestToken === token) onUnauthorized?.(message);
          throw new ApiError(message, response.status, firstValidation?.field);
        }
        if (!isRecord(payload)) throw new ApiError('The server returned an empty or invalid response. Please retry.', response.status);
        return payload;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        if (controller.signal.aborted) throw new ApiError('The request was interrupted or took too long. Please retry.');
        throw new ApiError('Cannot reach the server. Check your connection and that the backend is running, then retry.');
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', abort);
      }
    },
  };
}

