"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { Building2, ScanLine, Shield, Users } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { config } from "@/lib/config";

export default function LandingPage() {
  const { session, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading || !session) return;
    router.replace(session.user.tier === "assistant" ? "/desk" : "/dashboard");
  }, [session, loading, router]);

  if (loading || session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-900">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-white border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-950 via-brand-900 to-slate-900 text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 font-bold">
            AL
          </div>
          <span className="text-xl font-semibold">{config.appName}</span>
        </div>
        <nav className="flex items-center gap-3">
          <Link href="/login">
            <Button variant="ghost" className="text-white hover:bg-white/10">
              Sign in
            </Button>
          </Link>
          <Link href="/register">
            <Button>Create institution account</Button>
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-12">
        <section className="text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Media kit audits for every institution
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-brand-100">
            Multi-tenant equipment checkout with split-plane privacy: your patron
            data stays on your infrastructure; AuditLens tracks staff workflows
            and anonymized transaction metadata.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link href="/register">
              <Button>Register your institution</Button>
            </Link>
            <Link href="/login?demo=1">
              <Button variant="secondary" className="border-white/30 bg-transparent text-white">
                Try our demo
              </Button>
            </Link>
          </div>
        </section>

        <section className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Building2,
              title: "Per-institution tenants",
              text: "Each university gets its own account, staff roster, and data plane.",
            },
            {
              icon: Users,
              title: "Staff roles",
              text: "IT admins, supervisors, and desk assistants with scoped permissions.",
            },
            {
              icon: ScanLine,
              title: "Barcode desk flow",
              text: "Staff → borrower ID → asset → checklist in seconds.",
            },
            {
              icon: Shield,
              title: "Privacy by design",
              text: "Borrower PII on your servers; AuditLens sees hashed transaction metadata only.",
            },
          ].map((f) => (
            <Card key={f.title} className="bg-white/5 p-5 text-white backdrop-blur">
              <f.icon className="mb-3 text-brand-300" size={28} />
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-brand-100">{f.text}</p>
            </Card>
          ))}
        </section>
      </main>
    </div>
  );
}
