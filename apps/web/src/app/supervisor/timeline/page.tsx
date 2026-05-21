"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { dpFetch } from "@/lib/api";
import { LineChart, BarChart } from "@/components/simple-charts";

type Tab = "fleet" | "asset" | "user";

export default function TimelinePage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("fleet");
  const [assetTag, setAssetTag] = useState("KIT-CAM-A01");
  const [borrowerId, setBorrowerId] = useState("U12345678");
  const [days, setDays] = useState(30);
  const [fleet, setFleet] = useState<unknown[]>([]);
  const [assetData, setAssetData] = useState<{
    records: { auditType: string; createdAt: string; borrowerName: string | null }[];
    activeLoan: { dueAt: string; extensionCount: number } | null;
  } | null>(null);
  const [userData, setUserData] = useState<{
    records: { kitName: string; assetTag: string | null; auditType: string; createdAt: string }[];
  } | null>(null);
  const [heatmap, setHeatmap] = useState<{
    heatmap: { series: { day: string; auditType: string; count: number }[] };
    hourly: { hourly: { hour: number; count: number }[] };
  } | null>(null);
  const [extendDays, setExtendDays] = useState(2);

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session && session.user.tier === "assistant") router.replace("/desk");
  }, [session, loading, router]);

  const loadAnalytics = async () => {
    if (!session) return;
    const h = await dpFetch<typeof heatmap>(
      session.dpEndpoint,
      `/timeline/analytics/heatmap?days=${days}`,
      session.dpToken
    );
    setHeatmap(h);
  };

  const loadFleet = async () => {
    if (!session) return;
    const f = await dpFetch<{ fleet: unknown[] }>(
      session.dpEndpoint,
      "/timeline/fleet?page=1&pageSize=50",
      session.dpToken
    );
    setFleet(f.fleet);
    await loadAnalytics();
  };

  const loadAsset = async () => {
    if (!session) return;
    const a = await dpFetch<typeof assetData>(
      session.dpEndpoint,
      `/timeline/asset/${encodeURIComponent(assetTag)}?days=${days}`,
      session.dpToken
    );
    setAssetData(a);
    await loadAnalytics();
  };

  const loadUser = async () => {
    if (!session) return;
    const u = await dpFetch<typeof userData>(
      session.dpEndpoint,
      `/timeline/user/${encodeURIComponent(borrowerId)}?days=${days}&page=1`,
      session.dpToken
    );
    setUserData(u);
    await loadAnalytics();
  };

  useEffect(() => {
    if (!session) return;
    if (tab === "fleet") void loadFleet();
    if (tab === "asset") void loadAsset();
    if (tab === "user") void loadUser();
  }, [session, tab, days]);

  const extendLoan = async () => {
    if (!session || !assetData?.activeLoan) return;
    const newDue = new Date(assetData.activeLoan.dueAt);
    newDue.setDate(newDue.getDate() + extendDays);
    await dpFetch(
      session.dpEndpoint,
      `/loans/${encodeURIComponent(assetTag)}/extend`,
      session.dpToken,
      {
        method: "POST",
        body: JSON.stringify({ newDueAt: newDue.toISOString() }),
      }
    );
    void loadAsset();
  };

  const dailySeries =
    heatmap?.heatmap.series
      .filter((s) => s.auditType === "checkout")
      .map((s) => ({ day: s.day, count: s.count })) ?? [];

  const hourlySeries =
    heatmap?.hourly.hourly.map((h) => ({
      hour: `${h.hour}h`,
      count: h.count,
    })) ?? [];

  if (loading || !session) return null;

  return (
    <LayoutShell>
      <PageHeader
        title="Timeline & Analytics"
        subtitle="Fleet view, per-asset hand-offs, per-user history, busy periods"
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {(["fleet", "asset", "user"] as Tab[]).map((t) => (
          <Button
            key={t}
            variant={tab === t ? "primary" : "secondary"}
            onClick={() => setTab(t)}
          >
            {t === "fleet" ? "All devices" : t === "asset" ? "By asset" : "By user"}
          </Button>
        ))}
        <Input
          type="number"
          className="w-24"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          aria-label="Days"
        />
        <span className="self-center text-sm text-slate-500">day range</span>
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <LineChart
            data={dailySeries}
            labelKey="day"
            valueKey="count"
            title="Check-outs per day"
          />
        </Card>
        <Card className="p-4">
          <BarChart
            data={hourlySeries}
            labelKey="hour"
            valueKey="count"
            title="Desk activity by hour"
          />
        </Card>
      </div>

      {tab === "asset" && (
        <Card className="mb-4 p-4 flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-xs text-slate-500">Asset tag</label>
            <Input value={assetTag} onChange={(e) => setAssetTag(e.target.value)} />
          </div>
          <Button onClick={loadAsset}>Load</Button>
          {assetData?.activeLoan && (
            <>
              <Input
                type="number"
                className="w-20"
                value={extendDays}
                onChange={(e) => setExtendDays(Number(e.target.value))}
              />
              <Button variant="secondary" onClick={extendLoan}>
                Extend loan +{extendDays} days
              </Button>
            </>
          )}
        </Card>
      )}

      {tab === "user" && (
        <Card className="mb-4 p-4 flex gap-3 items-end">
          <div>
            <label className="text-xs text-slate-500">Borrower ID</label>
            <Input value={borrowerId} onChange={(e) => setBorrowerId(e.target.value)} />
          </div>
          <Button onClick={loadUser}>Load</Button>
        </Card>
      )}

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-4 py-2">Time</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Asset</th>
              <th className="px-4 py-2">Party</th>
            </tr>
          </thead>
          <tbody>
            {tab === "fleet" &&
              (fleet as { asset: { assetTag: string }; loan: { borrowerId: string; dueAt: string } | null }[]).map(
                (row, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-4 py-2">—</td>
                    <td className="px-4 py-2">status</td>
                    <td className="px-4 py-2 font-mono">{row.asset.assetTag}</td>
                    <td className="px-4 py-2 text-xs">
                      {row.loan
                        ? `Out → ${row.loan.borrowerId} until ${new Date(row.loan.dueAt).toLocaleDateString()}`
                        : "Available"}
                    </td>
                  </tr>
                )
              )}
            {tab === "asset" &&
              assetData?.records.map((r, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="px-4 py-2 whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2 capitalize">{r.auditType}</td>
                  <td className="px-4 py-2 font-mono">{assetTag}</td>
                  <td className="px-4 py-2">{r.borrowerName ?? "—"}</td>
                </tr>
              ))}
            {tab === "user" &&
              userData?.records.map((r, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="px-4 py-2 whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2 capitalize">{r.auditType}</td>
                  <td className="px-4 py-2 font-mono">{r.assetTag ?? "—"}</td>
                  <td className="px-4 py-2">{r.kitName}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </Card>
    </LayoutShell>
  );
}
