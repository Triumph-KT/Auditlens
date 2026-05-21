"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { dpFetch } from "@/lib/api";

interface Reservation {
  id: string;
  assetTag: string;
  borrowerId: string;
  borrowerName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  source: string;
  notes: string | null;
}

export default function ReservationsPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [list, setList] = useState<Reservation[]>([]);
  const [form, setForm] = useState({
    assetTag: "KIT-CAM-A02",
    borrowerId: "U12345678",
    startsAt: "",
    endsAt: "",
    notes: "",
  });

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session && session.user.tier === "assistant") router.replace("/desk");
  }, [session, loading, router]);

  const load = async () => {
    if (!session) return;
    const res = await dpFetch<{ reservations: Reservation[] }>(
      session.dpEndpoint,
      "/reservations?page=1&pageSize=100",
      session.dpToken
    );
    setList(res.reservations);
  };

  useEffect(() => {
    void load();
  }, [session]);

  const create = async () => {
    if (!session) return;
    const start = form.startsAt || new Date().toISOString();
    const end =
      form.endsAt ||
      new Date(Date.now() + 3 * 86400000).toISOString();
    await dpFetch(session.dpEndpoint, "/reservations", session.dpToken, {
      method: "POST",
      body: JSON.stringify({
        assetTag: form.assetTag,
        borrowerId: form.borrowerId,
        startsAt: start,
        endsAt: end,
        notes: form.notes,
      }),
    });
    void load();
  };

  const cancel = async (id: string) => {
    if (!session) return;
    await dpFetch(session.dpEndpoint, `/reservations/${id}`, session.dpToken, {
      method: "PATCH",
      body: JSON.stringify({ status: "cancelled" }),
    });
    void load();
  };

  if (loading || !session) return null;

  return (
    <LayoutShell>
      <PageHeader
        title="Reservations"
        subtitle="Manual bookings or sync from your existing reservation website"
      />

      <Card className="mb-6 p-4">
        <h2 className="mb-3 font-semibold">Create reservation</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            placeholder="Asset tag"
            value={form.assetTag}
            onChange={(e) => setForm((s) => ({ ...s, assetTag: e.target.value }))}
          />
          <Input
            placeholder="Borrower ID"
            value={form.borrowerId}
            onChange={(e) => setForm((s) => ({ ...s, borrowerId: e.target.value }))}
          />
          <Input
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm((s) => ({ ...s, startsAt: e.target.value }))}
          />
          <Input
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => setForm((s) => ({ ...s, endsAt: e.target.value }))}
          />
        </div>
        <Button className="mt-3" onClick={create}>
          Add reservation
        </Button>
      </Card>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-4 py-2">Asset</th>
              <th className="px-4 py-2">Borrower</th>
              <th className="px-4 py-2">Window</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Source</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-4 py-2 font-mono">{r.assetTag}</td>
                <td className="px-4 py-2">
                  {r.borrowerName ?? r.borrowerId}
                </td>
                <td className="px-4 py-2 text-xs whitespace-nowrap">
                  {new Date(r.startsAt).toLocaleString()} –{" "}
                  {new Date(r.endsAt).toLocaleString()}
                </td>
                <td className="px-4 py-2 capitalize">{r.status}</td>
                <td className="px-4 py-2">{r.source}</td>
                <td className="px-4 py-2">
                  {r.status === "confirmed" && (
                    <Button variant="ghost" onClick={() => cancel(r.id)}>
                      Cancel
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </LayoutShell>
  );
}
