import { test, expect } from "@playwright/test";

const CP = process.env.CONTROL_PLANE_URL ?? "http://localhost:4001";

async function getDpToken(request: import("@playwright/test").APIRequestContext) {
  const login = await request.post(`${CP}/auth/login`, {
    data: { email: "supervisor@demo.edu", password: "AuditLens2025!" },
  });
  const { token } = await login.json();
  const exchange = await request.post(`${CP}/auth/data-plane-token`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return exchange.json();
}

test.describe("Enterprise features", () => {
  test("institutional patron sync creates borrower", async ({ request }) => {
    const { dataPlaneToken, dataPlaneEndpoint } = await getDpToken(request);
    const res = await request.get(
      `${dataPlaneEndpoint}/borrowers/lookup/U99999999`,
      { headers: { Authorization: `Bearer ${dataPlaneToken}` } }
    );
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.source).toBe("alma");
    expect(body.borrower.displayName).toContain("Jordan");
  });

  test("asset lookup returns family checklist", async ({ request }) => {
    const { dataPlaneToken, dataPlaneEndpoint } = await getDpToken(request);
    const res = await request.get(
      `${dataPlaneEndpoint}/assets/lookup/KIT-CAM-A01`,
      { headers: { Authorization: `Bearer ${dataPlaneToken}` } }
    );
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.found).toBe(true);
    expect(body.components.length).toBeGreaterThan(0);
  });

  test("unknown asset returns 404", async ({ request }) => {
    const { dataPlaneToken, dataPlaneEndpoint } = await getDpToken(request);
    const res = await request.get(
      `${dataPlaneEndpoint}/assets/lookup/UNKNOWN-TAG-XYZ`,
      { headers: { Authorization: `Bearer ${dataPlaneToken}` } }
    );
    expect(res.status()).toBe(404);
  });

  test("checkout audit uses assetTag", async ({ request }) => {
    const login = await request.post(`${CP}/auth/login`, {
      data: { email: "assistant@demo.edu", password: "AuditLens2025!" },
    });
    const { token } = await login.json();
    const exchange = await request.post(`${CP}/auth/data-plane-token`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { dataPlaneToken, dataPlaneEndpoint } = await exchange.json();

    const asset = await request.get(
      `${dataPlaneEndpoint}/assets/lookup/KIT-LIGHT-C03`,
      { headers: { Authorization: `Bearer ${dataPlaneToken}` } }
    );
    const { components } = await asset.json();

    const audit = await request.post(`${dataPlaneEndpoint}/audits`, {
      headers: { Authorization: `Bearer ${dataPlaneToken}` },
      data: {
        auditType: "checkout",
        staffId: "STAFF-SAM-001",
        borrowerId: "U11223344",
        assetTag: "KIT-LIGHT-C03",
        components: components.map((c: { id: string; name: string }) => ({
          componentId: c.id,
          componentName: c.name,
          status: "intact",
        })),
      },
    });
    expect(audit.status()).toBe(201);
  });

  test("supervisor can extend loan", async ({ request }) => {
    const { dataPlaneToken, dataPlaneEndpoint } = await getDpToken(request);
    const newDue = new Date();
    newDue.setDate(newDue.getDate() + 5);
    const res = await request.post(
      `${dataPlaneEndpoint}/loans/KIT-LIGHT-C03/extend`,
      {
        headers: { Authorization: `Bearer ${dataPlaneToken}` },
        data: { newDueAt: newDue.toISOString(), reason: "Thesis extension" },
      }
    );
    expect(res.ok()).toBeTruthy();
  });

  test("timeline heatmap returns data", async ({ request }) => {
    const { dataPlaneToken, dataPlaneEndpoint } = await getDpToken(request);
    const res = await request.get(
      `${dataPlaneEndpoint}/timeline/analytics/heatmap?days=30`,
      { headers: { Authorization: `Bearer ${dataPlaneToken}` } }
    );
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.heatmap).toBeDefined();
    expect(body.hourly).toBeDefined();
  });

  test("institutional auth providers endpoint", async ({ request }) => {
    const res = await request.get(
      `${CP}/auth/institutional/providers?client=demo-university`
    );
    expect(res.ok()).toBeTruthy();
  });
});
