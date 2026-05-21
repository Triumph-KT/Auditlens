/**
 * Provision a new client tenant on the control plane.
 * Usage: PLATFORM_ADMIN_KEY=xxx pnpm provision:client
 */
const payload = {
  clientName: process.argv[2] ?? "New University Media Center",
  dataPlaneEndpoint: process.argv[3] ?? "http://localhost:4002",
  adminEmail: process.argv[4] ?? "admin@university.edu",
  adminPassword: process.argv[5] ?? "ChangeMeNow12345!",
  adminName: process.argv[6] ?? "IT Administrator",
};

const base = process.env.CONTROL_PLANE_URL ?? "http://localhost:4001";
const key = process.env.PLATFORM_ADMIN_KEY ?? "dev-platform-admin-key";

async function main() {
  const res = await fetch(`${base}/admin/provision-client`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Platform-Admin-Key": key,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    console.error("Provision failed:", data);
    process.exit(1);
  }
  console.log(JSON.stringify(data, null, 2));
  console.log("\nIMPORTANT: Give dataPlaneJwtSecret to client IT only. Configure on their data plane.");
}

main();
