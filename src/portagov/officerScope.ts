export type OfficerScope = "institution" | "platform";
export const OFFICER_SCOPES: OfficerScope[] = ["institution", "platform"];
export function rolesForScope(scope: OfficerScope): string[] {
  return scope === "platform" ? ["admin"] : ["officer", "inst_admin", "admin"];
}
export function canAccessScope(role: string, scope: OfficerScope): boolean {
  return rolesForScope(scope).includes(String(role || ""));
}
export function sessionKeyForScope(scope: OfficerScope): string {
  return `portagov-${scope}-session-v2`;
}
export function tokenKeyForScope(scope: OfficerScope): string {
  return `portagov-${scope}-token-v2`;
}
export function stripDemoCode<T extends Record<string, any>>(value: T): T {
  if (!value || typeof value !== "object") return value;
  const copy: Record<string, any> = { ...value };
  if ("demo_code" in copy) copy.demo_code = "";
  if ("dev_otp" in copy) delete copy.dev_otp;
  return copy as T;
}
export function officerFailClosed(scope: OfficerScope): Error & { status: number } {
  const err = new Error(
    scope === "platform"
      ? "Sign in to the PortaGov Console first. Nothing was changed."
      : "Sign in to the institution desk first. Nothing was changed.",
  ) as Error & { status: number };
  err.status = 401;
  return err;
}

export interface AuditReadScope {
  scope: OfficerScope;
  pinnedInstitution: string;
}

/** Who may read the audit trail, decided by the caller scope.
    Institution scope requires a session institution and is
    pinned to it: the caller institution is ignored, so the
    institution token can never be aimed at another institution,
    and a session with no institution fails closed instead of
    falling back to whatever the caller passed. Platform scope
    is the console reading with the platform token, filtered to
    the caller institution or every institution when empty, and
    an institution session never hijacks it. No scope, no read. */
export function resolveAuditReadScope(
  requestedScope: unknown,
  requestedInstitution: unknown,
  sessionInstitution: unknown,
): AuditReadScope | null {
  if (requestedScope === "institution") {
    const pinnedInstitution = String(sessionInstitution || "").trim();
    return pinnedInstitution ? { scope: "institution", pinnedInstitution } : null;
  }
  if (requestedScope === "platform") {
    return {
      scope: "platform",
      pinnedInstitution: String(requestedInstitution || "").trim(),
    };
  }
  return null;
}
