"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { config } from "@/lib/config";
import { dpFetch } from "@/lib/api";
import type { UserTier } from "@auditlens/shared";

type Tab = "staff" | "borrowers" | "requests" | "integrations" | "export" | "metadata";

export default function AdminPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("staff");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session && session.user.tier !== "it_admin") router.replace("/dashboard");
  }, [session, loading, router]);

  if (loading || !session || session.user.tier !== "it_admin") return null;

  const tabs: { id: Tab; label: string }[] = [
    { id: "staff", label: "Staff" },
    { id: "borrowers", label: "Borrowers" },
    { id: "requests", label: "Patron requests" },
    { id: "integrations", label: "Integrations" },
    { id: "export", label: "Export" },
    { id: "metadata", label: "Transaction metadata" },
  ];

  return (
    <LayoutShell>
      <PageHeader
        title="IT Administration"
        subtitle={`Institution: ${session.user.clientName} · Patron PII stays on ${session.dpEndpoint}`}
      />
      {message && (
        <p className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">
          {message}
        </p>
      )}
      <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === t.id
                ? "bg-brand-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "staff" && (
        <StaffTab session={session} onMessage={setMessage} />
      )}
      {tab === "borrowers" && (
        <BorrowersTab session={session} onMessage={setMessage} />
      )}
      {tab === "requests" && (
        <RequestsTab session={session} onMessage={setMessage} />
      )}
      {tab === "integrations" && (
        <IntegrationsTab session={session} onMessage={setMessage} />
      )}
      {tab === "export" && (
        <ExportTab session={session} onMessage={setMessage} />
      )}
      {tab === "metadata" && <MetadataTab session={session} />}
    </LayoutShell>
  );
}

function StaffTab({
  session,
  onMessage,
}: {
  session: NonNullable<ReturnType<typeof useAuth>["session"]>;
  onMessage: (m: string) => void;
}) {
  const [users, setUsers] = useState<
    { id: string; email: string; displayName: string; tier: string; isActive: boolean }[]
  >([]);
  const [newUser, setNewUser] = useState({
    email: "",
    password: "",
    displayName: "",
    tier: "assistant" as UserTier,
  });

  useEffect(() => {
    fetch(`${config.controlPlaneUrl}/users`, {
      headers: { Authorization: `Bearer ${session.cpToken}` },
    })
      .then((r) => r.json())
      .then((d) => setUsers(d.users ?? []));
  }, [session.cpToken]);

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
      onMessage("Staff user created");
      setNewUser({ email: "", password: "", displayName: "", tier: "assistant" });
    } else onMessage(data.error ?? "Failed");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-4">
        <h2 className="mb-4 font-semibold">Staff accounts (IT admin, supervisor, assistant)</h2>
        <ul className="divide-y text-sm">
          {users.map((u) => (
            <li key={u.id} className="flex justify-between py-2">
              <span>
                {u.displayName} — {u.email}
                {!u.isActive && " (inactive)"}
              </span>
              <span className="capitalize">{u.tier.replace("_", " ")}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-4">
        <h2 className="mb-4 font-semibold">Add staff</h2>
        <div className="space-y-2">
          <Input
            placeholder="Display name"
            value={newUser.displayName}
            onChange={(e) => setNewUser((s) => ({ ...s, displayName: e.target.value }))}
          />
          <Input
            type="email"
            placeholder="Email"
            value={newUser.email}
            onChange={(e) => setNewUser((s) => ({ ...s, email: e.target.value }))}
          />
          <Input
            type="password"
            placeholder="Password"
            value={newUser.password}
            onChange={(e) => setNewUser((s) => ({ ...s, password: e.target.value }))}
          />
          <select
            className="w-full rounded-lg border px-3 py-2 text-sm"
            value={newUser.tier}
            onChange={(e) =>
              setNewUser((s) => ({ ...s, tier: e.target.value as UserTier }))
            }
          >
            <option value="assistant">Assistant</option>
            <option value="supervisor">Supervisor</option>
            <option value="it_admin">IT Admin</option>
          </select>
          <Button onClick={createUser}>Create</Button>
        </div>
      </Card>
    </div>
  );
}

function BorrowersTab({
  session,
  onMessage,
}: {
  session: NonNullable<ReturnType<typeof useAuth>["session"]>;
  onMessage: (m: string) => void;
}) {
  const [borrowers, setBorrowers] = useState<
    {
      borrowerId: string;
      displayName: string;
      email: string | null;
      isActive: boolean;
    }[]
  >([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState({
    borrowerId: "",
    displayName: "",
    email: "",
    department: "",
  });
  const [csv, setCsv] = useState("");

  const load = () => {
    const path = q ? `/borrowers?q=${encodeURIComponent(q)}` : "/borrowers";
    dpFetch<{ borrowers: typeof borrowers }>(
      session.dpEndpoint,
      path,
      session.dpToken
    ).then((d) => setBorrowers(d.borrowers));
  };

  useEffect(() => {
    load();
  }, [session]);

  const create = async () => {
    await dpFetch(session.dpEndpoint, "/borrowers", session.dpToken, {
      method: "POST",
      body: JSON.stringify(form),
    });
    onMessage("Borrower created");
    load();
  };

  const importCsv = async () => {
    const rows = csv
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => {
        const [borrowerId, displayName, email, department] = line.split(",");
        return { borrowerId: borrowerId?.trim(), displayName: displayName?.trim(), email: email?.trim(), department: department?.trim() };
      })
      .filter((r) => r.borrowerId);
    const res = await dpFetch<{ created: number; skipped: number }>(
      session.dpEndpoint,
      "/borrowers/import",
      session.dpToken,
      { method: "POST", body: JSON.stringify({ rows }) }
    );
    onMessage(`Imported ${res.created}, skipped ${res.skipped}`);
    load();
  };

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex gap-2">
          <Input placeholder="Search ID or name" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button onClick={load}>Search</Button>
        </div>
        <div className="mt-4 max-h-64 overflow-auto text-sm">
          {borrowers.map((b) => (
            <div key={b.borrowerId} className="flex justify-between border-b py-2">
              <span className="font-mono">{b.borrowerId}</span>
              <span>{b.displayName}</span>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Create borrower manually</h2>
          <div className="space-y-2">
            <Input placeholder="Institutional ID" value={form.borrowerId} onChange={(e) => setForm((f) => ({ ...f, borrowerId: e.target.value }))} />
            <Input placeholder="Display name" value={form.displayName} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} />
            <Input placeholder="Email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            <Input placeholder="Department" value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} />
            <Button onClick={create}>Create patron</Button>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Bulk CSV import</h2>
          <p className="mb-2 text-xs text-slate-500">
            Header: borrowerId,displayName,email,department
          </p>
          <textarea
            className="h-32 w-full rounded border p-2 font-mono text-xs"
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            placeholder="borrowerId,displayName,email,department&#10;U11111111,Jane Doe,jane@edu,Film"
          />
          <Button className="mt-2" onClick={importCsv}>
            Import
          </Button>
        </Card>
      </div>
    </div>
  );
}

function RequestsTab({
  session,
  onMessage,
}: {
  session: NonNullable<ReturnType<typeof useAuth>["session"]>;
  onMessage: (m: string) => void;
}) {
  const [requests, setRequests] = useState<
    {
      id: string;
      borrowerId: string;
      displayName: string;
      email: string | null;
      requestedBy: string;
      status: string;
    }[]
  >([]);

  const load = () =>
    dpFetch<{ requests: typeof requests }>(
      session.dpEndpoint,
      "/borrowers/requests?status=pending",
      session.dpToken
    ).then((d) => setRequests(d.requests));

  useEffect(() => {
    load();
  }, [session]);

  const review = async (id: string, action: "approve" | "reject", mergeInto?: string) => {
    await dpFetch(session.dpEndpoint, `/borrowers/requests/${id}`, session.dpToken, {
      method: "PATCH",
      body: JSON.stringify({ action, mergeIntoBorrowerId: mergeInto }),
    });
    onMessage(action === "approve" ? "Approved — emails logged to console" : "Rejected");
    load();
  };

  return (
    <Card className="p-4">
      <h2 className="mb-4 font-semibold">Supervisor patron requests (pending IT review)</h2>
      {requests.length === 0 ? (
        <p className="text-sm text-slate-500">No pending requests.</p>
      ) : (
        <ul className="space-y-4">
          {requests.map((r) => (
            <li key={r.id} className="rounded-lg border p-4 text-sm">
              <div className="font-mono font-semibold">{r.borrowerId}</div>
              <div>{r.displayName} — {r.email}</div>
              <div className="text-slate-500">Requested by {r.requestedBy}</div>
              <div className="mt-2 flex gap-2">
                <Button onClick={() => review(r.id, "approve")}>Approve & create</Button>
                <Button variant="secondary" onClick={() => review(r.id, "reject")}>
                  Reject
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function IntegrationsTab({
  session,
  onMessage,
}: {
  session: NonNullable<ReturnType<typeof useAuth>["session"]>;
  onMessage: (m: string) => void;
}) {
  const [apiBaseUrl, setApiBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [mode, setMode] = useState<"demo" | "live">("demo");

  const save = async () => {
    await dpFetch(session.dpEndpoint, "/integrations/patron", session.dpToken, {
      method: "PUT",
      body: JSON.stringify({
        name: "Patron directory",
        integrationType: "oidc_patron",
        isEnabled: true,
        configJson: {
          mode,
          apiBaseUrl: mode === "live" ? apiBaseUrl : undefined,
          apiKey: mode === "live" ? apiKey : undefined,
        },
      }),
    });
    onMessage("Patron directory settings saved");
  };

  const test = async () => {
    const res = await dpFetch<{ ok: boolean; message: string }>(
      session.dpEndpoint,
      "/integrations/patron/test",
      session.dpToken,
      { method: "POST" }
    );
    onMessage(res.message);
  };

  return (
    <Card className="p-4 max-w-xl">
      <h2 className="mb-4 font-semibold">Patron directory (Alma / campus API / LDAP REST)</h2>
      <p className="mb-4 text-sm text-slate-600">
        Configure how borrower IDs are resolved when scanned at the desk. Live mode calls
        your API at scan time; demo mode uses built-in sample IDs.
      </p>
      <select
        className="mb-4 w-full rounded border px-3 py-2 text-sm"
        value={mode}
        onChange={(e) => setMode(e.target.value as "demo" | "live")}
      >
        <option value="demo">Demo directory</option>
        <option value="live">Live API</option>
      </select>
      {mode === "live" && (
        <>
          <Input
            className="mb-2"
            placeholder="API base URL (e.g. https://api.university.edu/patrons)"
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
          />
          <Input
            className="mb-4"
            placeholder="API key / bearer token"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </>
      )}
      <div className="flex gap-2">
        <Button onClick={save}>Save</Button>
        <Button variant="secondary" onClick={test}>
          Test connection
        </Button>
      </div>
    </Card>
  );
}

function ExportTab({
  session,
  onMessage,
}: {
  session: NonNullable<ReturnType<typeof useAuth>["session"]>;
  onMessage: (m: string) => void;
}) {
  const [opts, setOpts] = useState({
    includeBorrowers: true,
    includeAudits: true,
    includeAssets: true,
    includeReservations: true,
    anonymizeBorrowerNames: false,
  });

  const run = async (full: boolean) => {
    const path = full ? "/export/full" : "/export/custom";
    const data = await dpFetch<Record<string, unknown>>(
      session.dpEndpoint,
      path,
      session.dpToken,
      full ? undefined : { method: "POST", body: JSON.stringify(opts) }
    );
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditlens-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    onMessage("Export downloaded");
  };

  return (
    <Card className="p-4 max-w-lg">
      <h2 className="mb-4 font-semibold">Export institution data (full PII on your data plane)</h2>
      <Button className="mb-4" onClick={() => run(true)}>
        Full export
      </Button>
      <h3 className="mb-2 text-sm font-medium">Custom export</h3>
      {Object.entries(opts).map(([k, v]) => (
        <label key={k} className="mb-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={v}
            onChange={(e) => setOpts((o) => ({ ...o, [k]: e.target.checked }))}
          />
          {k}
        </label>
      ))}
      <Button variant="secondary" onClick={() => run(false)}>
        Custom export
      </Button>
    </Card>
  );
}

function MetadataTab({
  session,
}: {
  session: NonNullable<ReturnType<typeof useAuth>["session"]>;
}) {
  const [events, setEvents] = useState<
    { eventType: string; borrowerIdHash: string | null; assetTag: string | null; occurredAt: string }[]
  >([]);

  useEffect(() => {
    fetch(`${config.controlPlaneUrl}/transactions?days=30`, {
      headers: { Authorization: `Bearer ${session.cpToken}` },
    })
      .then((r) => r.json())
      .then((d) => setEvents(d.events ?? []));
  }, [session.cpToken]);

  return (
    <Card className="p-4">
      <h2 className="mb-2 font-semibold">AuditLens control-plane metadata (no patron PII)</h2>
      <p className="mb-4 text-sm text-slate-600">
        Hashed borrower IDs and asset tags only — for platform-wide auditability without
        storing names or emails on AuditLens servers.
      </p>
      <div className="max-h-96 overflow-auto text-xs font-mono">
        {events.map((e) => (
          <div key={e.occurredAt + e.eventType} className="border-b py-1">
            {e.occurredAt} {e.eventType} hash={e.borrowerIdHash ?? "—"} asset=
            {e.assetTag ?? "—"}
          </div>
        ))}
      </div>
    </Card>
  );
}
