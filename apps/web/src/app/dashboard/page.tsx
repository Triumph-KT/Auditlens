"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, FileText, Activity } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { config } from "@/lib/config";
import { dpFetch, type AuditRecord } from "@/lib/api";

interface Alert {
  id: string;
  title: string;
  message: string;
  severity: string;
  status: string;
  kitId: string;
  createdAt: string;
}

export default function DashboardPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [analytics, setAnalytics] = useState<{
    eventCounts: { eventType: string; count: number }[];
    recentActivity: { eventType: string; createdAt: string }[];
  } | null>(null);
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session && session.user.tier === "assistant") router.replace("/desk");
  }, [session, loading, router]);

  useEffect(() => {
    if (!session) return;
    const load = async () => {
      const [usageRes, auditsRes, alertsRes] = await Promise.all([
        fetch(`${config.controlPlaneUrl}/analytics/usage?days=30`, {
          headers: { Authorization: `Bearer ${session.cpToken}` },
        }).then((r) => r.json()),
        dpFetch<{ records: AuditRecord[] }>(
          session.dpEndpoint,
          "/audits?limit=20",
          session.dpToken
        ),
        dpFetch<{ alerts: Alert[] }>(
          session.dpEndpoint,
          "/alerts?status=open",
          session.dpToken
        ),
      ]);
      setAnalytics(usageRes);
      setAudits(auditsRes.records);
      setAlerts(alertsRes.alerts);
    };
    void load();
  }, [session]);

  if (loading || !session) return null;

  const acknowledge = async (id: string) => {
    await dpFetch(session.dpEndpoint, `/alerts/${id}/acknowledge`, session.dpToken, {
      method: "PATCH",
    });
    setAlerts((a) => a.filter((x) => x.id !== id));
  };

  return (
    <LayoutShell>
      <PageHeader
        title="Supervisor Dashboard"
        subtitle="Usage analytics (control plane) · Audit history & alerts (your data plane)"
      />

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-slate-500">
            <Activity size={18} /> Platform activity (30d)
          </div>
          <div className="mt-2 space-y-1">
            {analytics?.eventCounts?.map((e) => (
              <div key={e.eventType} className="flex justify-between text-sm">
                <span className="capitalize">{e.eventType.replace(/_/g, " ")}</span>
                <span className="font-semibold">{e.count}</span>
              </div>
            )) ?? <span className="text-sm text-slate-400">Loading…</span>}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-2xl font-bold text-slate-900">{audits.length}</div>
          <div className="text-sm text-slate-500">Recent audits shown</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="text-amber-500" size={20} />
            <span className="text-2xl font-bold">{alerts.length}</span>
          </div>
          <div className="text-sm text-slate-500">Open supervisor alerts</div>
        </Card>
      </div>

      {alerts.length > 0 && (
        <Card className="mb-6 p-4">
          <h2 className="mb-3 font-semibold text-slate-900">Open alerts</h2>
          <ul className="space-y-3">
            {alerts.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-amber-100 bg-amber-50 px-4 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone={a.severity === "critical" ? "danger" : "warning"}>
                      {a.severity}
                    </Badge>
                    <span className="font-medium">{a.title}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{a.message}</p>
                  <p className="mt-1 font-mono text-xs text-slate-500">{a.kitId}</p>
                </div>
                <Button variant="secondary" onClick={() => acknowledge(a.id)}>
                  Acknowledge
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <FileText size={18} /> Audit log
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-4 py-2">Time</th>
                <th className="px-4 py-2">Type</th>
                <th className="px-4 py-2">Kit</th>
                <th className="px-4 py-2">Borrower</th>
                <th className="px-4 py-2">Staff</th>
                <th className="px-4 py-2">Issues</th>
              </tr>
            </thead>
            <tbody>
              {audits.map((a) => (
                <tr key={a.id} className="border-t border-slate-100">
                  <td className="px-4 py-2 whitespace-nowrap">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2 capitalize">{a.auditType}</td>
                  <td className="px-4 py-2">
                    <div className="font-medium">{a.kitName}</div>
                    <div className="font-mono text-xs text-slate-500">{a.kitId}</div>
                  </td>
                  <td className="px-4 py-2">{a.borrowerName ?? a.borrowerId}</td>
                  <td className="px-4 py-2 font-mono text-xs">{a.staffId}</td>
                  <td className="px-4 py-2">
                    {a.hasIssues ? (
                      <Badge tone="warning">Yes</Badge>
                    ) : (
                      <Badge tone="success">Clean</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {session.user.tier === "it_admin" && (
        <div className="mt-4">
          <Link href="/admin">
            <Button variant="secondary">Open IT Admin panel →</Button>
          </Link>
        </div>
      )}
    </LayoutShell>
  );
}
