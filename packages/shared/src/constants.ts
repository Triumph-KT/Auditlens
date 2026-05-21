export const USER_TIERS = ["supervisor", "it_admin", "assistant"] as const;

export const AUDIT_TYPES = ["checkout", "checkin"] as const;

export const COMPONENT_STATUSES = ["intact", "missing", "damaged"] as const;

export const SUBSCRIPTION_STATUSES = [
  "active",
  "trial",
  "suspended",
  "cancelled",
] as const;

export const USAGE_EVENT_TYPES = [
  "login",
  "logout",
  "audit_started",
  "audit_completed",
  "audit_blocked",
  "report_viewed",
  "export_requested",
] as const;

export const ALERT_SEVERITIES = ["info", "warning", "critical"] as const;

export const ALERT_STATUSES = ["open", "acknowledged", "resolved"] as const;

export const DP_TOKEN_TTL_SECONDS = 900; // 15 minutes
export const CP_TOKEN_TTL_SECONDS = 86400; // 24 hours
