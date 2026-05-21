"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { dpFetch } from "@/lib/api";

interface PendingReg {
  id: string;
  scannedTag: string;
  proposedFamilyCode: string | null;
  proposedName: string | null;
  createdAt: string;
}

interface FleetRow {
  asset: { assetTag: string; status: string; serialNumber: string | null; unitLabel: string | null };
  familyName: string;
  familyCode: string;
  loan: { borrowerId: string; dueAt: string } | null;
}

export default function InventoryPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState<PendingReg[]>([]);
  const [fleet, setFleet] = useState<FleetRow[]>([]);
  const [registerTag, setRegisterTag] = useState("");
  const [familyCode, setFamilyCode] = useState("FAM-CANON-C300");
  const [unitLabel, setUnitLabel] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session && session.user.tier === "assistant") router.replace("/desk");
  }, [session, loading, router]);

  const load = async () => {
    if (!session) return;
    const [p, f] = await Promise.all([
      dpFetch<{ registrations: PendingReg[] }>(
        session.dpEndpoint,
        "/assets/registrations/pending",
        session.dpToken
      ),
      dpFetch<{ fleet: FleetRow[] }>(
        session.dpEndpoint,
        "/timeline/fleet?page=1&pageSize=100",
        session.dpToken
      ),
    ]);
    setPending(p.registrations);
    setFleet(f.fleet);
  };

  useEffect(() => {
    void load();
  }, [session]);

  const approve = async (id: string, tag: string) => {
    if (!session) return;
    await dpFetch(session.dpEndpoint, `/assets/registrations/${id}/approve`, session.dpToken, {
      method: "POST",
      body: JSON.stringify({
        familyCode: familyCode || "FAM-CANON-C300",
        unitLabel: unitLabel || tag,
      }),
    });
    setMessage(`Approved ${tag}`);
    void load();
  };

  const registerNew = async () => {
    if (!session || !registerTag) return;
    await dpFetch(session.dpEndpoint, "/assets", session.dpToken, {
      method: "POST",
      body: JSON.stringify({
        assetTag: registerTag,
        familyCode,
        unitLabel: unitLabel || registerTag,
      }),
    });
    setMessage(`Registered ${registerTag}`);
    setRegisterTag("");
    void load();
  };

  const syncAlma = async () => {
    if (!session) return;
    const r = await dpFetch<{ created: number; updated: number }>(
      session.dpEndpoint,
      "/integrations/alma/sync",
      session.dpToken,
      { method: "POST" }
    );
    setMessage(`Alma sync: ${r.created} created, ${r.updated} updated`);
    void load();
  };

  if (loading || !session) return null;

  return (
    <LayoutShell>
      <PageHeader
        title="Inventory & Registration"
        subtitle="Register unique units, approve desk scans, sync from Alma/ILS"
        actions={
          <Button variant="secondary" onClick={syncAlma}>
            Sync Alma catalog
          </Button>
        }
      />

      {message && (
        <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">
          {message}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 font-semibold">Quick register new device</h2>
          <div className="space-y-3">
            <Input
              placeholder="Asset tag (barcode)"
              value={registerTag}
              onChange={(e) => setRegisterTag(e.target.value)}
            />
            <Input
              placeholder="Family code e.g. FAM-CANON-C300"
              value={familyCode}
              onChange={(e) => setFamilyCode(e.target.value)}
            />
            <Input
              placeholder="Unit label"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
            />
            <Button onClick={registerNew}>Register asset</Button>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 font-semibold">
            Pending desk scans ({pending.length})
          </h2>
          {pending.length === 0 ? (
            <p className="text-sm text-slate-500">No pending registrations</p>
          ) : (
            <ul className="space-y-2 max-h-64 overflow-y-auto">
              {pending.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-amber-100 bg-amber-50 px-3 py-2"
                >
                  <span className="font-mono font-medium">{p.scannedTag}</span>
                  <Button
                    variant="secondary"
                    onClick={() => approve(p.id, p.scannedTag)}
                  >
                    Approve
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3 font-semibold">
          All assets ({fleet.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-4 py-2">Tag</th>
                <th className="px-4 py-2">Family</th>
                <th className="px-4 py-2">Unit</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Loan</th>
              </tr>
            </thead>
            <tbody>
              {fleet.map((row) => (
                <tr key={row.asset.assetTag} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-mono">{row.asset.assetTag}</td>
                  <td className="px-4 py-2">{row.familyName}</td>
                  <td className="px-4 py-2">{row.asset.unitLabel ?? "—"}</td>
                  <td className="px-4 py-2">
                    <Badge
                      tone={
                        row.asset.status === "available"
                          ? "success"
                          : row.asset.status === "checked_out"
                            ? "warning"
                            : "info"
                      }
                    >
                      {row.asset.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {row.loan
                      ? `${row.loan.borrowerId} · due ${new Date(row.loan.dueAt).toLocaleDateString()}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </LayoutShell>
  );
}
