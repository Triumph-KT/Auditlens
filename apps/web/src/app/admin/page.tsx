"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Users, Package, UserCircle } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { config } from "@/lib/config";
import { dpFetch } from "@/lib/api";
import type { UserTier } from "@auditlens/shared";

interface CpUser {
  id: string;
  email: string;
  displayName: string;
  tier: string;
  staffBarcodeId: string | null;
  isActive: boolean;
}

export default function AdminPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<CpUser[]>([]);
  const [exporting, setExporting] = useState(false);
  const [newUser, setNewUser] = useState<{
    email: string;
    password: string;
    displayName: string;
    tier: UserTier;
  }>({
    email: "",
    password: "",
    displayName: "",
    tier: "assistant",
  });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session && session.user.tier !== "it_admin") router.replace("/dashboard");
  }, [session, loading, router]);

  useEffect(() => {
    if (!session) return;
    fetch(`${config.controlPlaneUrl}/users`, {
      headers: { Authorization: `Bearer ${session.cpToken}` },
    })
      .then((r) => r.json())
      .then((d) => setUsers(d.users ?? []));
  }, [session]);

  if (loading || !session) return null;

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await dpFetch<Record<string, unknown>>(
        session.dpEndpoint,
        "/export/full",
        session.dpToken
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `auditlens-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage("Export downloaded");
    } catch {
      setMessage("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const createUser = async () => {
    const res = await fetch(`${config.controlPlaneUrl}/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.cpToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(newUser),
    });
    const data = await res.json();
    if (res.ok) {
      setUsers((u) => [...u, data.user]);
      setMessage("User created");
      setNewUser({ email: "", password: "", displayName: "", tier: "assistant" });
    } else {
      setMessage("Failed to create user");
    }
  };

  return (
    <LayoutShell>
      <PageHeader
        title="IT Administration"
        subtitle="Manage users, export data plane records, client-owned infrastructure"
        actions={
          <Button onClick={handleExport} disabled={exporting}>
            <Download size={16} className="mr-2" />
            {exporting ? "Exporting…" : "Full data export"}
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
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <Users size={18} /> Control plane users
          </h2>
          <ul className="divide-y divide-slate-100">
            {users.map((u) => (
              <li key={u.id} className="flex justify-between py-3 text-sm">
                <div>
                  <div className="font-medium">{u.displayName}</div>
                  <div className="text-slate-500">{u.email}</div>
                  {u.staffBarcodeId && (
                    <div className="font-mono text-xs text-slate-400">
                      {u.staffBarcodeId}
                    </div>
                  )}
                </div>
                <span className="capitalize text-slate-600">{u.tier.replace("_", " ")}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <UserCircle size={18} /> Add user
          </h2>
          <div className="space-y-3">
            <Input
              placeholder="Display name"
              value={newUser.displayName}
              onChange={(e) =>
                setNewUser((s) => ({ ...s, displayName: e.target.value }))
              }
            />
            <Input
              type="email"
              placeholder="Email"
              value={newUser.email}
              onChange={(e) => setNewUser((s) => ({ ...s, email: e.target.value }))}
            />
            <Input
              type="password"
              placeholder="Password (min 12 chars)"
              value={newUser.password}
              onChange={(e) =>
                setNewUser((s) => ({ ...s, password: e.target.value }))
              }
            />
            <select
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              value={newUser.tier}
              onChange={(e) =>
                setNewUser((s) => ({
                  ...s,
                  tier: e.target.value as UserTier,
                }))
              }
            >
              <option value="assistant">Assistant</option>
              <option value="supervisor">Supervisor</option>
              <option value="it_admin">IT Admin</option>
            </select>
            <Button onClick={createUser}>Create user</Button>
          </div>
        </Card>
      </div>

      <Card className="mt-6 p-4">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <Package size={18} /> Data plane endpoint
        </h2>
        <p className="font-mono text-sm text-slate-600">{session.dpEndpoint}</p>
        <p className="mt-2 text-sm text-slate-500">
          Audit data never leaves this endpoint. Control plane only issues scoped tokens.
        </p>
      </Card>
    </LayoutShell>
  );
}
