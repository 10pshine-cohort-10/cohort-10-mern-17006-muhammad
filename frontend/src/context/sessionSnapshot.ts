import type { useOptionalAuth } from "./AuthContext";
import { SessionChangedError } from "./AuthErrors";

export interface SessionSnapshot {
  hasAuthProvider: boolean;
  verified: boolean;
  userId: string | null;
  token: string | null;
}

type OptionalAuth = ReturnType<typeof useOptionalAuth>;

export function getSessionSnapshot(auth: OptionalAuth): SessionSnapshot {
  if (!auth) {
    return {
      hasAuthProvider: false,
      verified: true,
      userId: null,
      token: localStorage.getItem("token"),
    };
  }
  return {
    hasAuthProvider: true,
    verified:
      auth.sessionStatus === "authenticated" &&
      Boolean(auth.user?.id) &&
      Boolean(auth.sessionToken),
    userId: auth.user?.id ?? null,
    token: auth.sessionToken,
  };
}

export function getSessionKey(snapshot: SessionSnapshot): string {
  return snapshot.hasAuthProvider
    ? `${snapshot.verified ? "v" : "u"}:${snapshot.userId ?? ""}:${snapshot.token ?? ""}`
    : "no-auth";
}

export function isSessionMatching(
  initiating: SessionSnapshot,
  current: SessionSnapshot,
): boolean {
  if (initiating.token !== localStorage.getItem("token")) {
    return false;
  }
  if (!initiating.hasAuthProvider) {
    return true;
  }
  return (
    initiating.verified &&
    current.verified &&
    current.userId === initiating.userId &&
    current.token === initiating.token
  );
}

export function assertVerifiedSession(
  initiating: SessionSnapshot,
  current: SessionSnapshot = initiating,
): void {
  if (initiating.hasAuthProvider && !initiating.verified) {
    throw new SessionChangedError();
  }
  if (!isSessionMatching(initiating, current)) {
    throw new SessionChangedError();
  }
}

export function getAuthHeaders(
  token: string | null,
): { Authorization: string } | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}
