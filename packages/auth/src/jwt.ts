import * as jose from "jose";
import type {
  ControlPlaneTokenPayload,
  DataPlaneTokenPayload,
  UserTier,
} from "@auditlens/shared";
import {
  CP_TOKEN_TTL_SECONDS,
  DP_TOKEN_TTL_SECONDS,
} from "@auditlens/shared";

export async function signControlPlaneToken(
  payload: Omit<ControlPlaneTokenPayload, "type" | "iat" | "exp">,
  secret: string
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new jose.SignJWT({ ...payload, type: "cp" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${CP_TOKEN_TTL_SECONDS}s`)
    .sign(key);
}

export async function verifyControlPlaneToken(
  token: string,
  secret: string
): Promise<ControlPlaneTokenPayload> {
  const key = new TextEncoder().encode(secret);
  const { payload } = await jose.jwtVerify(token, key);
  if (payload.type !== "cp") throw new Error("Invalid token type");
  return payload as unknown as ControlPlaneTokenPayload;
}

export async function signDataPlaneToken(
  payload: Omit<DataPlaneTokenPayload, "type" | "iat" | "exp">,
  tenantSecret: string
): Promise<string> {
  const key = new TextEncoder().encode(tenantSecret);
  return new jose.SignJWT({ ...payload, type: "dp" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DP_TOKEN_TTL_SECONDS}s`)
    .sign(key);
}

export async function verifyDataPlaneToken(
  token: string,
  tenantSecret: string
): Promise<DataPlaneTokenPayload> {
  const key = new TextEncoder().encode(tenantSecret);
  const { payload } = await jose.jwtVerify(token, key);
  if (payload.type !== "dp") throw new Error("Invalid token type");
  return payload as unknown as DataPlaneTokenPayload;
}

export function tierCanAccessDataPlaneHistory(tier: UserTier): boolean {
  return tier === "supervisor" || tier === "it_admin";
}

export function tierCanManageDataPlane(tier: UserTier): boolean {
  return tier === "it_admin";
}

export function tierCanManageStaff(tier: UserTier): boolean {
  return tier === "it_admin" || tier === "supervisor";
}

export function tierCanCreateStaffTier(
  actorTier: UserTier,
  targetTier: UserTier
): boolean {
  if (actorTier === "it_admin") return true;
  if (actorTier === "supervisor") {
    return targetTier === "supervisor" || targetTier === "assistant";
  }
  return false;
}

export function tierCanViewControlAnalytics(tier: UserTier): boolean {
  return tier === "supervisor" || tier === "it_admin";
}
