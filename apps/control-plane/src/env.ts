export const env = {
  port: Number(process.env.CONTROL_PLANE_PORT ?? 4001),
  databaseUrl:
    process.env.CONTROL_DATABASE_URL ??
    "postgresql://auditlens:auditlens@localhost:54320/auditlens_control",
  jwtSecret:
    process.env.CONTROL_PLANE_JWT_SECRET ??
    "dev-control-plane-jwt-secret-change-in-production-min-32-chars",
  encryptionKey:
    process.env.CONTROL_PLANE_ENCRYPTION_KEY ??
    "dev-encryption-key-change-in-production-32b",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3020",
};
