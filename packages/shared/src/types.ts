import type {
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  AUDIT_TYPES,
  COMPONENT_STATUSES,
  SUBSCRIPTION_STATUSES,
  USAGE_EVENT_TYPES,
  USER_TIERS,
} from "./constants.js";

export type UserTier = (typeof USER_TIERS)[number];
export type AuditType = (typeof AUDIT_TYPES)[number];
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export type UsageEventType = (typeof USAGE_EVENT_TYPES)[number];
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export interface ControlPlaneTokenPayload {
  sub: string;
  email: string;
  clientId: string;
  clientName: string;
  tier: UserTier;
  dataPlaneEndpoint: string;
  type: "cp";
  iat: number;
  exp: number;
}

export interface DataPlaneTokenPayload {
  sub: string;
  email: string;
  clientId: string;
  tier: UserTier;
  staffId?: string;
  type: "dp";
  iat: number;
  exp: number;
}

export interface KitComponent {
  id: string;
  name: string;
  required: boolean;
}

export interface AuditComponentInput {
  componentId: string;
  componentName: string;
  status: ComponentStatus;
  notes?: string;
}
