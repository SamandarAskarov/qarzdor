"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { recordPaymentAction } from "@/app/actions/payments";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, Input, NativeSelect } from "@/components/ui/form-controls";
import { MoneyInput } from "./money-input";
import { PAYMENT_METHOD_LABELS } from "@/lib/domain";
import { formatMoney, formatNumber, parseMoneyInput } from "@/lib/format";
import { PAYMENT_METHODS, paymentSchema } from "@/lib/validation";

export interface OpenDebtOption {
  id: string;
  title: string;
  customer_name: string;
  remaining_amount: number;
}

function newKey() {
  return crypto.randomUUID();
}

export function PaymentDialog({
  children,
  debts,
  debtId,
}: {
  children: React.ReactNode;
  /** Open debts to choose from. With `debtId`, only that one is used. */
  debts: OpenDebtOption[];
  debtId?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      debtId: debtId ?? "",
      amount: "",
      method: "cash" as const,
      note: "",
      paidAt: "",
      idempotencyKey: "",
    },
  });
  const { errors } = form.formState;
  const selectedId = useWatch({ control: form.control, name: "debtId" });
  const amountRaw = useWatch({ control: form.control, name: "amount" });
  const selected = useMemo(() => debts.find((d) => d.id === selectedId), [debts, selectedId]);
  const amount = parseMoneyInput(String(amountRaw ?? "")) ?? 0;
  const after = selected ? selected.remaining_amount - amount : null;

  function openChange(o: boolean) {
    setOpen(o);
    setError(null);
    if (o) {
      // A fresh idempotency key per payment attempt: retries/double-clicks reuse it.
      form.reset({ debtId: debtId ?? "", amount: "", method: "cash", note: "", paidAt: "", idempotencyKey: newKey() });
    }
  }

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = await recordPaymentAction(values);
      if (!res.ok) {
        setError(res.error);
        if (res.fieldErrors?.amount) form.setError("amount", { message: res.fieldErrors.amount });
        return;
      }
      toast.success(res.message ?? "Toʻlov qabul qilindi");
      setOpen(false);
      router.refresh();
    });
  });

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent title="Toʻlov qabul qilish" description="Toʻlov qarz qoldigʻidan avtomatik ayiriladi">
        {debts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Toʻlanmagan qarz yoʻq.</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />
            <input type="hidden" {...form.register("idempotencyKey")} />
            {!debtId ? (
              <Field label="Qarz" htmlFor="p-debt" error={errors.debtId?.message} required>
                <NativeSelect id="p-debt" {...form.register("debtId")}>
                  <option value="">Qarzni tanlang…</option>
                  {debts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.customer_name} — {d.title} ({formatNumber(d.remaining_amount)} soʻm)
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : (
              <input type="hidden" {...form.register("debtId")} />
            )}

            {selected && (
              <div className="rounded-lg bg-muted px-4 py-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Qolgan qarz</span>
                  <span className="tabular font-semibold">{formatMoney(selected.remaining_amount)}</span>
                </div>
                {amount > 0 && after !== null && (
                  <div className="mt-1 flex justify-between">
                    <span className="text-muted-foreground">Toʻlovdan keyin</span>
                    <span className={`tabular font-medium ${after < 0 ? "text-danger" : after === 0 ? "text-emerald-700" : ""}`}>
                      {after < 0 ? "Ortiqcha toʻlov!" : after === 0 ? "Toʻliq yopiladi" : formatMoney(after)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <Field label="Summa" htmlFor="p-amount" error={errors.amount?.message} required>
              <div className="flex gap-2">
                <div className="flex-1">
                  <MoneyInput id="p-amount" placeholder="0" aria-invalid={!!errors.amount} {...form.register("amount")} />
                </div>
                {selected && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      form.setValue("amount", formatNumber(selected.remaining_amount).replace(/ /g, " "), {
                        shouldValidate: true,
                      })
                    }
                  >
                    Toʻliq
                  </Button>
                )}
              </div>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Toʻlov usuli" htmlFor="p-method" required>
                <NativeSelect id="p-method" {...form.register("method")}>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Sana va vaqt" htmlFor="p-date" error={errors.paidAt?.message} hint="Boʻsh qolsa — hozir">
                <Input id="p-date" type="datetime-local" {...form.register("paidAt")} />
              </Field>
            </div>
            <Field label="Izoh" htmlFor="p-note" error={errors.note?.message}>
              <Input id="p-note" placeholder="Ixtiyoriy" {...form.register("note")} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" variant="accent" loading={pending} disabled={after !== null && after < 0}>
                Toʻlovni saqlash
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
