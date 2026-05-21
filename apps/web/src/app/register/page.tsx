"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { config } from "@/lib/config";

type StaffRow = {
  email: string;
  displayName: string;
  tier: "supervisor" | "it_admin";
  institutionalId: string;
  password: string;
};

export default function RegisterPage() {
  const router = useRouter();
  const [institutionName, setInstitutionName] = useState("");
  const [slug, setSlug] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [staff, setStaff] = useState<StaffRow[]>([
    {
      email: "",
      displayName: "",
      tier: "it_admin",
      institutionalId: "",
      password: "",
    },
    {
      email: "",
      displayName: "",
      tier: "supervisor",
      institutionalId: "",
      password: "",
    },
  ]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const addStaff = () => {
    setStaff((s) => [
      ...s,
      {
        email: "",
        displayName: "",
        tier: "supervisor",
        institutionalId: "",
        password: "",
      },
    ]);
  };

  const updateStaff = (i: number, patch: Partial<StaffRow>) => {
    setStaff((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };

  const removeStaff = (i: number) => {
    if (staff.length <= 1) return;
    setStaff((rows) => rows.filter((_, j) => j !== i));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(
        `${config.controlPlaneUrl}/public/register-institution`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            institutionName,
            slug: slug || undefined,
            contactEmail,
            staff,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Registration failed");
      router.push(
        `/login?slug=${encodeURIComponent(data.client.slug)}&registered=1`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10">
      <div className="mx-auto max-w-2xl px-4">
        <Link href="/" className="text-sm text-brand-700 hover:underline">
          ← Back to home
        </Link>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          Register your institution
        </h1>
        <p className="mt-2 text-slate-600">
          Create your tenant and initial IT admin / supervisor accounts. Patron
          (borrower) data is managed separately on your institution&apos;s data plane.
        </p>

        <Card className="mt-6 p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="mb-1 block text-sm font-medium">Institution name</label>
              <Input
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Institution code (optional URL slug)
              </label>
              <Input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. demo-university"
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Contact email</label>
              <Input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-semibold">Initial staff accounts</h2>
                <Button type="button" variant="secondary" onClick={addStaff}>
                  <Plus size={14} className="mr-1" /> Add
                </Button>
              </div>
              <div className="space-y-4">
                {staff.map((s, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-slate-200 p-4 space-y-2"
                  >
                    <div className="flex justify-between">
                      <select
                        className="rounded border px-2 py-1 text-sm"
                        value={s.tier}
                        onChange={(e) =>
                          updateStaff(i, {
                            tier: e.target.value as "supervisor" | "it_admin",
                          })
                        }
                      >
                        <option value="it_admin">IT Admin</option>
                        <option value="supervisor">Supervisor</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeStaff(i)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <Input
                      placeholder="Full name"
                      value={s.displayName}
                      onChange={(e) =>
                        updateStaff(i, { displayName: e.target.value })
                      }
                      required
                    />
                    <Input
                      type="email"
                      placeholder="Email"
                      value={s.email}
                      onChange={(e) => updateStaff(i, { email: e.target.value })}
                      required
                    />
                    <Input
                      placeholder="Institutional ID (staff barcode)"
                      value={s.institutionalId}
                      onChange={(e) =>
                        updateStaff(i, { institutionalId: e.target.value })
                      }
                    />
                    <Input
                      type="password"
                      placeholder="Password (min 12 chars)"
                      value={s.password}
                      onChange={(e) =>
                        updateStaff(i, { password: e.target.value })
                      }
                      required
                      minLength={12}
                    />
                  </div>
                ))}
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating tenant…" : "Create institution"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
