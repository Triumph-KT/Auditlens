"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { dpFetch } from "@/lib/api";

export default function PatronRequestsPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({
    borrowerId: "",
    displayName: "",
    email: "",
    department: "",
    notes: "",
  });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (session?.user.tier === "assistant") router.replace("/desk");
  }, [session, loading, router]);

  if (loading || !session) return null;

  const submit = async () => {
    try {
      const res = await dpFetch<{ message: string }>(
        session.dpEndpoint,
        "/borrowers/requests",
        session.dpToken,
        { method: "POST", body: JSON.stringify(form) }
      );
      setMessage(res.message);
      setForm({
        borrowerId: "",
        displayName: "",
        email: "",
        department: "",
        notes: "",
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed");
    }
  };

  return (
    <LayoutShell>
      <PageHeader
        title="Request new patron"
        subtitle="Does not create the borrower directly — IT reviews, checks duplicates, then approves"
      />
      <Card className="max-w-lg p-4">
        <p className="mb-4 text-sm text-slate-600">
          Use this when a community member, student, or employee needs borrowing access
          but is not yet in the directory. IT will verify eligibility and notify the patron
          by email when approved.
        </p>
        <div className="space-y-3">
          <Input
            placeholder="Institutional ID (barcode)"
            value={form.borrowerId}
            onChange={(e) => setForm((f) => ({ ...f, borrowerId: e.target.value }))}
          />
          <Input
            placeholder="Full name"
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
          />
          <Input
            type="email"
            placeholder="Email (for approval notice)"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
          <Input
            placeholder="Department (optional)"
            value={form.department}
            onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
          />
          <Input
            placeholder="Notes for IT"
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
          <Button onClick={submit}>Submit to IT</Button>
        </div>
        {message && (
          <p className="mt-4 rounded-lg bg-brand-50 px-3 py-2 text-sm">{message}</p>
        )}
      </Card>
    </LayoutShell>
  );
}
