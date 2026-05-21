"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { config } from "@/lib/config";
import type { UserTier } from "@auditlens/shared";

export default function SupervisorStaffPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<
    { id: string; email: string; displayName: string; tier: string }[]
  >([]);
  const [newUser, setNewUser] = useState({
    email: "",
    password: "",
    displayName: "",
    tier: "assistant" as UserTier,
  });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session && session.user.tier === "assistant") router.replace("/desk");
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
  if (session.user.tier === "assistant") return null;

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
      setMessage("Account created");
    } else setMessage(data.error ?? "Failed");
  };

  return (
    <LayoutShell>
      <PageHeader
        title="Staff management"
        subtitle="Supervisors can create supervisor and assistant accounts"
      />
      {message && (
        <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm">{message}</p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-4 font-semibold">Team</h2>
          <ul className="divide-y text-sm">
            {users.map((u) => (
              <li key={u.id} className="flex justify-between py-2">
                <span>{u.displayName}</span>
                <span className="capitalize">{u.tier}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-4">
          <h2 className="mb-4 font-semibold">Add account</h2>
          <div className="space-y-2">
            <Input
              placeholder="Name"
              value={newUser.displayName}
              onChange={(e) => setNewUser((s) => ({ ...s, displayName: e.target.value }))}
            />
            <Input
              type="email"
              value={newUser.email}
              onChange={(e) => setNewUser((s) => ({ ...s, email: e.target.value }))}
            />
            <Input
              type="password"
              value={newUser.password}
              onChange={(e) => setNewUser((s) => ({ ...s, password: e.target.value }))}
            />
            <select
              className="w-full rounded border px-3 py-2 text-sm"
              value={newUser.tier}
              onChange={(e) =>
                setNewUser((s) => ({ ...s, tier: e.target.value as UserTier }))
              }
            >
              <option value="assistant">Assistant</option>
              <option value="supervisor">Supervisor</option>
            </select>
            <Button onClick={createUser}>Create</Button>
          </div>
        </Card>
      </div>
    </LayoutShell>
  );
}
