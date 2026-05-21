export const env = {
  port: Number(process.env.DATA_PLANE_PORT ?? 4002),
  databaseUrl:
    process.env.DATA_DATABASE_URL ??
    "postgresql://auditlens:auditlens@localhost:54330/auditlens_data_demo",
  jwtSecret:
    process.env.DATA_PLANE_JWT_SECRET ??
    "demo-university-data-plane-jwt-secret-min-32-characters-long",
  clientId: process.env.DATA_PLANE_CLIENT_ID ?? "demo-university",
  clientName:
    process.env.DATA_PLANE_CLIENT_NAME ?? "Demo University Media Center",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3020",
};
