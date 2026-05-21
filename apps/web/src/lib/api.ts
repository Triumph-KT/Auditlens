import { config } from "./config";
import type { UserTier, AuditType, ComponentStatus } from "@auditlens/shared";

export interface LoginUser {
  id: string;
  email: string;
  displayName: string;
  tier: UserTier;
  staffBarcodeId: string | null;
  clientId: string;
  clientName: string;
  dataPlaneEndpoint: string;
  subscriptionStatus: string;
}

export async function controlPlaneLogin(
  email: string,
  password: string,
  clientSlug: string
) {
  const res = await fetch(`${config.controlPlaneUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, clientSlug }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Login failed");
  return data as { token: string; user: LoginUser };
}

export async function exchangeDataPlaneToken(cpToken: string) {
  const res = await fetch(`${config.controlPlaneUrl}/auth/data-plane-token`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cpToken}`,
      "Content-Type": "application/json",
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Token exchange failed");
  return data as {
    dataPlaneToken: string;
    dataPlaneEndpoint: string;
    expiresIn: number;
  };
}

export async function dpFetch<T>(
  endpoint: string,
  path: string,
  token: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${endpoint}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(
      typeof data.error === "string" ? data.error : data.reason ?? "Request failed"
    ) as Error & { status?: number; data?: unknown };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export interface KitBlueprint {
  kitId: string;
  kitName: string;
  assetTag: string;
  components: { id: string; name: string; required: boolean }[];
}

export interface Borrower {
  borrowerId: string;
  displayName: string;
  department?: string | null;
}

export interface AuditRecord {
  id: string;
  auditType: AuditType;
  staffId: string;
  borrowerId: string;
  borrowerName: string | null;
  kitId: string;
  kitName: string;
  hasIssues: boolean;
  createdAt: string;
}

export interface ComponentInput {
  componentId: string;
  componentName: string;
  status: ComponentStatus;
  notes?: string;
}

export async function submitAudit(
  endpoint: string,
  token: string,
  payload: {
    auditType: AuditType;
    staffId: string;
    borrowerId: string;
    assetTag: string;
    kitId?: string;
    notes?: string;
    components: ComponentInput[];
  }
) {
  return dpFetch<{ record: AuditRecord }>(endpoint, "/audits", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function logUsageEvent(
  cpToken: string,
  eventType: string,
  metadata?: Record<string, unknown>
) {
  await fetch(`${config.controlPlaneUrl}/analytics/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cpToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ eventType, metadata }),
  });
}
