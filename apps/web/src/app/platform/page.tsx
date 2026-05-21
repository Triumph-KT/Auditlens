"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { config } from "@/lib/config";

export default function PlatformPage() {
  const [adminKey, setAdminKey] = useState("");
  const [clients, setClients] = useState<
    { slug: string; clientName: string; subscriptionStatus: string }[]
  >([]);

  const load = () => {
    fetch(`${config.controlPlaneUrl}/admin/clients`, {
      headers: { "X-Platform-Admin-Key": adminKey },
    })
      .then((r) => r.json())
      .then((d) => setClients(d.clients ?? []));
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <Link href="/" className="text-sm text-brand-700">
        ← Home
      </Link>
      <PageHeader
        title="AuditLens platform"
        subtitle="Manage all institution tenants (platform operator)"
      />
      <Card className="mb-6 max-w-md p-4">
        <Input
          type="password"
          placeholder="Platform admin key"
          value={adminKey}
          onChange={(e) => setAdminKey(e.target.value)}
        />
        <Button className="mt-2" onClick={load}>
          Load institutions
        </Button>
      </Card>
      <Card className="p-4">
        <ul className="divide-y text-sm">
          {clients.map((c) => (
            <li key={c.slug} className="flex justify-between py-3">
              <span className="font-medium">{c.clientName}</span>
              <span className="font-mono text-slate-500">{c.slug}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
