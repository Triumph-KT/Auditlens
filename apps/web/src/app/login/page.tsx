"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { Button, Card, Input } from "@/components/ui";
import { config } from "@/lib/config";

const DEMO_SLUG = "demo-university";
const DEMO_ACCOUNTS = [
  { email: "assistant@demo.edu", role: "Desk Assistant" },
  { email: "supervisor@demo.edu", role: "Supervisor" },
  { email: "itadmin@demo.edu", role: "IT Admin" },
];

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [clientSlug, setClientSlug] = useState(DEMO_SLUG);
  const [email, setEmail] = useState("assistant@demo.edu");
  const [password, setPassword] = useState("AuditLens2025!");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);

  useEffect(() => {
    if (params.get("demo") === "1") {
      setClientSlug(DEMO_SLUG);
      setEmail("supervisor@demo.edu");
    }
    const slug = params.get("slug");
    if (slug) setClientSlug(slug);
    if (params.get("registered") === "1") setRegistered(true);
  }, [params]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password, clientSlug);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-950 via-brand-900 to-slate-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center text-white">
          <Link href="/" className="text-sm text-brand-200 hover:underline">
            ← {config.appName} home
          </Link>
          <h1 className="mt-4 text-3xl font-bold">Sign in</h1>
          <p className="mt-2 text-brand-200">Staff access for your institution</p>
        </div>

        <Card className="p-6">
          {registered && (
            <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
              Institution created. Sign in with the accounts you registered.
            </p>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Institution code
              </label>
              <Input
                value={clientSlug}
                onChange={(e) => setClientSlug(e.target.value)}
                placeholder="e.g. demo-university"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Email
              </label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Password
              </label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Demo institution ({DEMO_SLUG}) — password: AuditLens2025!
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((a) => (
                <button
                  key={a.email}
                  type="button"
                  onClick={() => {
                    setClientSlug(DEMO_SLUG);
                    setEmail(a.email);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-left text-sm hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-800">{a.role}</span>
                  <span className="text-slate-500">{a.email}</span>
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-brand-900" />}>
      <LoginForm />
    </Suspense>
  );
}
