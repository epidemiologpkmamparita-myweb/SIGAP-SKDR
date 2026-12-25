import { auth, signOutFirebase } from '../lib/firebase';

// In-memory session token & authorized fetch helper.
// Supports both PostgreSQL password session tokens (skdr_sess_*) and live Firebase ID tokens.
// Raw tokens are intentionally kept in JS memory / Firebase Auth SDK only (never stored in localStorage).

let inMemoryAuthToken: string | null = null;
let inMemoryActiveUnitId: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setActiveUnitId(unitId: string | null): void {
  inMemoryActiveUnitId = unitId && unitId.trim() ? unitId.trim() : null;
}

export function getActiveUnitId(): string | null {
  return inMemoryActiveUnitId;
}

export function setOnUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export function normalizeLoginEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export async function clearAllAuthSessionState(): Promise<void> {
  inMemoryAuthToken = null;
  inMemoryActiveUnitId = null;
  if (auth.currentUser) {
    try {
      await signOutFirebase();
    } catch {
      // ignore signOut failure
    }
  }
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  let bearerToken: string | null = inMemoryAuthToken;

  if (!bearerToken && auth.currentUser) {
    try {
      bearerToken = await auth.currentUser.getIdToken();
    } catch {
      bearerToken = null;
    }
  }

  if (bearerToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${bearerToken}`);
  }
  if (inMemoryActiveUnitId && !headers.has('X-Active-Unit-Id')) {
    headers.set('X-Active-Unit-Id', inMemoryActiveUnitId);
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  if (response.status === 401 && bearerToken) {
    inMemoryAuthToken = null;
    if (onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
  }

  return response;
}
