"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { LayoutShell } from "@/components/layout-shell";
import { PageHeader } from "@/components/ui";
import { DeskWorkflow } from "@/components/desk-workflow";

export default function DeskPage() {
  const { session, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
  }, [session, loading, router]);

  if (loading || !session) return null;

  return (
    <LayoutShell>
      <PageHeader
        title="Audit Desk"
        subtitle="Hands-free barcode workflow — staff → borrower → kit → inspect → submit"
      />
      <DeskWorkflow />
    </LayoutShell>
  );
}
