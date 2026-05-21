import { test, expect } from "@playwright/test";

const CP = process.env.CONTROL_PLANE_URL ?? "http://localhost:4001";
const WEB = process.env.WEB_URL ?? "http://localhost:3020";

test.describe("AuditLens platform E2E", () => {
  test("health endpoints", async ({ request }) => {
    const cp = await request.get(`${CP}/health`);
    expect(cp.ok()).toBeTruthy();
    const dp = await request.get("http://localhost:4002/health");
    expect(dp.ok()).toBeTruthy();
  });

  test("full checkout audit via API", async ({ request }) => {
    const login = await request.post(`${CP}/auth/login`, {
      data: { email: "assistant@demo.edu", password: "AuditLens2025!" },
    });
    expect(login.ok()).toBeTruthy();
    const { token } = await login.json();

    const exchange = await request.post(`${CP}/auth/data-plane-token`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(exchange.ok()).toBeTruthy();
    const { dataPlaneToken, dataPlaneEndpoint } = await exchange.json();

    const kitRes = await request.get(
      `${dataPlaneEndpoint}/assets/lookup/KIT-CAM-A01`,
      { headers: { Authorization: `Bearer ${dataPlaneToken}` } }
    );
    expect(kitRes.ok()).toBeTruthy();
    const { components } = await kitRes.json();

    const audit = await request.post(`${dataPlaneEndpoint}/audits`, {
      headers: { Authorization: `Bearer ${dataPlaneToken}` },
      data: {
        auditType: "checkout",
        staffId: "STAFF-SAM-001",
        borrowerId: "U12345678",
        assetTag: "KIT-CAM-A01",
        components: components.map((c: { id: string; name: string }) => ({
          componentId: c.id,
          componentName: c.name,
          status: "intact",
        })),
      },
    });
    expect(audit.status()).toBe(201);
  });

  test("checkout blocked when component damaged", async ({ request }) => {
    const login = await request.post(`${CP}/auth/login`, {
      data: { email: "assistant@demo.edu", password: "AuditLens2025!" },
    });
    const { token } = await login.json();
    const exchange = await request.post(`${CP}/auth/data-plane-token`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { dataPlaneToken, dataPlaneEndpoint } = await exchange.json();

    const kitRes = await request.get(
      `${dataPlaneEndpoint}/assets/lookup/KIT-AUDIO-B02`,
      { headers: { Authorization: `Bearer ${dataPlaneToken}` } }
    );
    const { components } = await kitRes.json();

    const audit = await request.post(`${dataPlaneEndpoint}/audits`, {
      headers: { Authorization: `Bearer ${dataPlaneToken}` },
      data: {
        auditType: "checkout",
        staffId: "STAFF-SAM-001",
        borrowerId: "U87654321",
        assetTag: "KIT-AUDIO-B02",
        components: components.map(
          (c: { id: string; name: string }, i: number) => ({
            componentId: c.id,
            componentName: c.name,
            status: i === 0 ? "damaged" : "intact",
          })
        ),
      },
    });
    expect(audit.status()).toBe(422);
    const body = await audit.json();
    expect(body.blocked).toBe(true);
  });

  test("desk UI login and navigate", async ({ page }) => {
    await page.goto(`${WEB}/login`);
    await page.locator('input[type="email"]').fill("supervisor@demo.edu");
    await page.locator('input[type="password"]').fill("AuditLens2025!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/dashboard/);
    await expect(page.getByText("Supervisor Dashboard")).toBeVisible();
  });

  test("assistant cannot access audit history API", async ({ request }) => {
    const login = await request.post(`${CP}/auth/login`, {
      data: { email: "assistant@demo.edu", password: "AuditLens2025!" },
    });
    const { token } = await login.json();
    const exchange = await request.post(`${CP}/auth/data-plane-token`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { dataPlaneToken, dataPlaneEndpoint } = await exchange.json();

    const history = await request.get(`${dataPlaneEndpoint}/audits`, {
      headers: { Authorization: `Bearer ${dataPlaneToken}` },
    });
    expect(history.status()).toBe(403);
  });
});
