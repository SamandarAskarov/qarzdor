"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, Textarea } from "@/components/ui/form-controls";
import type { ActionResult } from "@/lib/errors";

/**
 * Confirmation dialog for consequential actions. With `requireReason`, the user
 * must type a reason, which is stored in the audit trail.
 */
export function ConfirmAction({
  trigger,
  title,
  description,
  confirmLabel = "Tasdiqlash",
  variant = "danger",
  requireReason = false,
  action,
  redirectTo,
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: ButtonProps["variant"];
  requireReason?: boolean;
  action: (input: { reason: string }) => Promise<ActionResult<unknown>>;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    if (requireReason && reason.trim().length < 3) {
      setError("Sababini yozing (kamida 3 ta belgi).");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await action({ reason: reason.trim() });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.message ?? "Bajarildi");
      setOpen(false);
      setReason("");
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(null); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={title} description={description}>
        <div className="space-y-4">
          <FormError message={error} />
          {requireReason && (
            <Field label="Sabab" htmlFor="confirm-reason" required>
              <Textarea id="confirm-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
            </Field>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Bekor qilish
            </Button>
            <Button type="button" variant={variant} loading={pending} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
