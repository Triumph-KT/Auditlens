"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ScanLine,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import type { AuditType, ComponentStatus } from "@auditlens/shared";
import { useAuth } from "@/lib/auth";
import {
  dpFetch,
  submitAudit,
  logUsageEvent,
  type KitBlueprint,
  type Borrower,
  type ComponentInput,
} from "@/lib/api";
import { Badge, Button, Card } from "./ui";

type Step = "staff" | "borrower" | "kit" | "inspect" | "done";

const STATUS_OPTIONS: { value: ComponentStatus; label: string; tone: "success" | "warning" | "danger" }[] = [
  { value: "intact", label: "Intact", tone: "success" },
  { value: "missing", label: "Missing", tone: "warning" },
  { value: "damaged", label: "Damaged", tone: "danger" },
];

export function DeskWorkflow() {
  const { session } = useAuth();
  const [auditType, setAuditType] = useState<AuditType>("checkout");
  const [step, setStep] = useState<Step>("staff");
  const [staffId, setStaffId] = useState("");
  const [borrower, setBorrower] = useState<Borrower | null>(null);
  const [kit, setKit] = useState<KitBlueprint | null>(null);
  const [componentStates, setComponentStates] = useState<
    Record<string, ComponentStatus>
  >({});
  const [scanBuffer, setScanBuffer] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [blockedReason, setBlockedReason] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const focusScanner = useCallback(() => {
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  useEffect(() => {
    focusScanner();
  }, [step, focusScanner]);

  const reset = () => {
    setStep("staff");
    setStaffId("");
    setBorrower(null);
    setKit(null);
    setComponentStates({});
    setError("");
    setBlockedReason("");
    setScanBuffer("");
    focusScanner();
  };

  const handleScanSubmit = async (value: string) => {
    if (!session) return;
    const code = value.trim();
    if (!code) return;
    setError("");
    setScanBuffer("");

    const { dpEndpoint, dpToken, cpToken, user } = session;

    try {
      if (step === "staff") {
        if (user.staffBarcodeId && code !== user.staffBarcodeId) {
          setError(`Expected staff ID ${user.staffBarcodeId}`);
          return;
        }
        await dpFetch(dpEndpoint, "/staff/validate", dpToken, {
          method: "POST",
          body: JSON.stringify({ staffId: code }),
        });
        setStaffId(code);
        setStep("borrower");
        await logUsageEvent(cpToken, "audit_started", { step: "staff", auditType });
        focusScanner();
        return;
      }

      if (step === "borrower") {
        const res = await dpFetch<{ borrower: Borrower }>(
          dpEndpoint,
          `/borrowers/lookup/${encodeURIComponent(code)}`,
          dpToken
        );
        setBorrower(res.borrower);
        setStep("kit");
        focusScanner();
        return;
      }

      if (step === "kit") {
        try {
          const res = await dpFetch<{ kit: KitBlueprint }>(
            dpEndpoint,
            `/kits?barcode=${encodeURIComponent(code)}`,
            dpToken
          );
          const resolved: KitBlueprint = {
            ...res.kit,
            assetTag: res.kit.assetTag ?? res.kit.kitId,
          };
          setKit(resolved);
          const initial: Record<string, ComponentStatus> = {};
          for (const c of resolved.components) {
            initial[c.id] = "intact";
          }
          setComponentStates(initial);
          setStep("inspect");
        } catch (kitErr) {
          const e = kitErr as Error & { status?: number };
          if (e.status === 404) {
            await dpFetch(dpEndpoint, "/assets/register-request", dpToken, {
              method: "POST",
              body: JSON.stringify({ scannedTag: code }),
            }).catch(() => {});
            setError(
              `Asset "${code}" is not registered. A supervisor has been notified to add it.`
            );
            return;
          }
          throw kitErr;
        }
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleScanSubmit(scanBuffer);
    }
  };

  const allRequiredChecked =
    kit?.components.every(
      (c) => !c.required || componentStates[c.id] !== undefined
    ) ?? false;

  const canSubmit =
    step === "inspect" &&
    allRequiredChecked &&
    kit &&
    borrower &&
    staffId;

  const handleSubmitAudit = async () => {
    if (!session || !kit || !borrower || !canSubmit) return;
    setSubmitting(true);
    setError("");
    setBlockedReason("");

    const components: ComponentInput[] = kit.components.map((c) => ({
      componentId: c.id,
      componentName: c.name,
      status: componentStates[c.id] ?? "intact",
    }));

    try {
      await submitAudit(session.dpEndpoint, session.dpToken, {
        auditType,
        staffId,
        borrowerId: borrower.borrowerId,
        assetTag: kit.assetTag,
        kitId: kit.kitId,
        components,
      });
      await logUsageEvent(session.cpToken, "audit_completed", {
        auditType,
        assetTag: kit.assetTag,
      });
      setStep("done");
    } catch (err) {
      const e = err as Error & { status?: number; data?: { reason?: string; blocked?: boolean } };
      if (e.status === 422 && e.data?.blocked) {
        setBlockedReason(e.data.reason ?? "Checkout blocked due to kit issues");
        await logUsageEvent(session.cpToken, "audit_blocked", { assetTag: kit.assetTag });
      } else {
        setError(e.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels: Record<Step, string> = {
    staff: "Scan Staff ID",
    borrower: "Scan Borrower ID",
    kit: "Scan Asset Tag (unique unit ID)",
    inspect: "Inspect Components",
    done: "Complete",
  };

  const stepIndex = ["staff", "borrower", "kit", "inspect", "done"].indexOf(step);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-slate-200 bg-white p-1">
          {(["checkout", "checkin"] as AuditType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setAuditType(t);
                reset();
              }}
              className={`rounded-md px-4 py-2 text-sm font-semibold capitalize ${
                auditType === t
                  ? "bg-brand-600 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <Badge tone="info">{auditType === "checkout" ? "Check-Out Audit" : "Check-In Audit"}</Badge>
      </div>

      <div className="flex gap-2">
        {["staff", "borrower", "kit", "inspect", "done"].map((s, i) => (
          <div
            key={s}
            className={`h-1.5 flex-1 rounded-full ${
              i <= stepIndex ? "bg-brand-600" : "bg-slate-200"
            }`}
          />
        ))}
      </div>

      {step !== "done" && step !== "inspect" && (
        <Card className="p-6">
          <div className="flex items-center gap-3 text-brand-700">
            <ScanLine size={28} />
            <div>
              <h2 className="text-xl font-bold text-slate-900">{stepLabels[step]}</h2>
              <p className="text-sm text-slate-500">
                Point barcode scanner here — press Enter after scan
              </p>
            </div>
          </div>
          <input
            ref={inputRef}
            type="text"
            value={scanBuffer}
            onChange={(e) => setScanBuffer(e.target.value)}
            onKeyDown={onKeyDown}
            className="scan-input mt-4 w-full rounded-xl border-2 border-dashed border-brand-300 bg-brand-50 px-4 py-4 font-mono text-lg"
            placeholder={
              step === "staff"
                ? "STAFF-SAM-001"
                : step === "borrower"
                  ? "U12345678"
                  : "KIT-CAM-A01"
            }
            autoComplete="off"
            aria-label={stepLabels[step]}
          />
          {error && (
            <p className="mt-3 flex items-center gap-2 text-sm text-red-600">
              <AlertTriangle size={16} /> {error}
            </p>
          )}
        </Card>
      )}

      {(staffId || borrower || kit) && step !== "done" && (
        <div className="grid gap-3 md:grid-cols-3">
          {staffId && (
            <Card className="p-4">
              <div className="text-xs text-slate-500">Staff</div>
              <div className="font-mono font-semibold">{staffId}</div>
            </Card>
          )}
          {borrower && (
            <Card className="p-4">
              <div className="text-xs text-slate-500">Borrower</div>
              <div className="font-semibold">{borrower.displayName}</div>
              <div className="font-mono text-sm text-slate-600">{borrower.borrowerId}</div>
            </Card>
          )}
          {kit && (
            <Card className="p-4">
              <div className="text-xs text-slate-500">Kit</div>
              <div className="font-semibold">{kit.kitName}</div>
              <div className="font-mono text-sm text-slate-600">{kit.kitId}</div>
            </Card>
          )}
        </div>
      )}

      {step === "inspect" && kit && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
            <h3 className="font-semibold text-slate-900">Component checklist</h3>
            <p className="text-sm text-slate-500">
              Mark each item — checkout blocks if any item is missing or damaged
            </p>
          </div>
          <ul className="divide-y divide-slate-100">
            {kit.components.map((comp) => (
              <li
                key={comp.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <span className="font-medium text-slate-800">
                  {comp.name}
                  {comp.required && (
                    <span className="ml-1 text-red-500">*</span>
                  )}
                </span>
                <div className="flex gap-2">
                  {STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setComponentStates((s) => ({
                          ...s,
                          [comp.id]: opt.value,
                        }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        componentStates[comp.id] === opt.value
                          ? opt.tone === "success"
                            ? "bg-emerald-600 text-white"
                            : opt.tone === "warning"
                              ? "bg-amber-500 text-white"
                              : "bg-red-600 text-white"
                          : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-4 py-4">
            <Button variant="secondary" onClick={reset}>
              <RotateCcw size={16} className="mr-2" />
              Start over
            </Button>
            <Button onClick={handleSubmitAudit} disabled={!canSubmit || submitting}>
              {submitting ? "Submitting…" : "Submit audit"}
              <ArrowRight size={16} className="ml-2" />
            </Button>
          </div>
          {blockedReason && (
            <div className="mx-4 mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
              <strong>Blocked:</strong> {blockedReason}
            </div>
          )}
          {error && !blockedReason && (
            <div className="mx-4 mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}
        </Card>
      )}

      {step === "done" && (
        <Card className="p-8 text-center">
          <CheckCircle2 className="mx-auto text-emerald-500" size={48} />
          <h2 className="mt-4 text-2xl font-bold text-slate-900">Audit recorded</h2>
          <p className="mt-2 text-slate-600">
            {auditType === "checkout" ? "Check-out" : "Check-in"} saved to your data plane.
          </p>
          <Button className="mt-6" onClick={reset}>
            Next audit
          </Button>
        </Card>
      )}
    </div>
  );
}
