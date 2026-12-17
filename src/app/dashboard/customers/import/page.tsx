import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { hasFeature } from "@/lib/plans";
import { can } from "@/lib/domain";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { ImportWizard } from "@/components/app/import-wizard";

export const metadata: Metadata = { title: "Mijozlarni import qilish" };

export default async function ImportPage() {
  const ctx = await requirePermission("data.import");
  const allowed = hasFeature(ctx.subscription.plan, ctx.subscription.status, "importExport");

  return (
    <>
      <Link href="/dashboard/customers" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Mijozlar
      </Link>
      <PageHeader
        title="Mijozlarni import qilish"
        description="Excel yoki CSV fayldagi mavjud mijozlar roʻyxatini bir necha daqiqada koʻchiring"
      />
      {allowed && ctx.writable ? (
        <ImportWizard />
      ) : (
        <Card>
          <EmptyState
            icon={<Lock />}
            title="Import BUSINESS va PRO tariflarida mavjud"
            description={ctx.writable ? "Excel import/eksport uchun tarifingizni yangilang." : "Obuna muddati tugagan."}
            action={
              can(ctx.role, "billing.manage") ? (
                <Button asChild>
                  <Link href="/dashboard/subscription">Tariflarni koʻrish</Link>
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}
    </>
  );
}
