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
