"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { createDebtAction, updateDebtAction } from "@/app/actions/debts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { MoneyInput } from "./money-input";
import { debtEditSchema, debtSchema } from "@/lib/validation";

export interface CustomerOption {
  id: string;
  full_name: string;
  phone: string | null;
}

export function NewDebtDialog({
  children,
  customers,
  customerId,
  today,
}: {
  children: React.ReactNode;
  customers: CustomerOption[];
  customerId?: string;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    resolver: zodResolver(debtSchema),
    defaultValues: {
      customerId: customerId ?? "",
      title: "",
      description: "",
      amount: "",
      issuedOn: today,
      dueDate: "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = await createDebtAction(values);
      if (!res.ok) {
        setError(res.error);
        if (res.fieldErrors) {
          for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as "title", { message: v });
        }
        return;
      }
      toast.success(res.message ?? "Qarz qoʻshildi");
      setOpen(false);
      form.reset({ customerId: customerId ?? "", title: "", description: "", amount: "", issuedOn: today, dueDate: "" });
      router.refresh();
    });
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(null); }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent title="Qarz qoʻshish" description="Mijozga nasiyaga berilgan tovar yoki xizmat">
        {customers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Avval mijoz qoʻshing.</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />
            {!customerId && (
              <Field label="Mijoz" htmlFor="d-customer" error={errors.customerId?.message} required>
                <NativeSelect id="d-customer" aria-invalid={!!errors.customerId} {...form.register("customerId")}>
                  <option value="">Mijozni tanlang…</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                      {c.phone ? ` · ${c.phone}` : ""}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <Field label="Nomi" htmlFor="d-title" error={errors.title?.message} required>
              <Input id="d-title" placeholder="Masalan: 50 qop sement" aria-invalid={!!errors.title} {...form.register("title")} />
            </Field>
            <Field label="Summa" htmlFor="d-amount" error={errors.amount?.message} required>
              <MoneyInput id="d-amount" placeholder="0" aria-invalid={!!errors.amount} {...form.register("amount")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Berilgan sana" htmlFor="d-issued" error={errors.issuedOn?.message} required>
                <Input id="d-issued" type="date" max={today} {...form.register("issuedOn")} />
              </Field>
              <Field label="Toʻlov muddati" htmlFor="d-due" error={errors.dueDate?.message} hint="Ixtiyoriy">
                <Input id="d-due" type="date" {...form.register("dueDate")} />
              </Field>
            </div>
            <Field label="Izoh" htmlFor="d-desc" error={errors.description?.message}>
              <Textarea id="d-desc" rows={2} {...form.register("description")} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" loading={pending}>
                Qarzni saqlash
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function EditDebtDialog({
  children,
  debt,
}: {
  children: React.ReactNode;
  debt: { id: string; title: string; description: string | null; due_date: string | null; issued_on: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(debtEditSchema),
    defaultValues: { title: debt.title, description: debt.description ?? "", dueDate: debt.due_date ?? "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = await updateDebtAction(debt.id, values);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.message ?? "Saqlandi");
      setOpen(false);
      router.refresh();
    });
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent title="Qarzni tahrirlash" description="Summani oʻzgartirib boʻlmaydi — xato boʻlsa, qarzni bekor qilib, yangisini kiriting.">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormError message={error} />
          <Field label="Nomi" htmlFor="e-title" error={errors.title?.message} required>
            <Input id="e-title" {...form.register("title")} />
          </Field>
          <Field label="Toʻlov muddati" htmlFor="e-due" error={errors.dueDate?.message}>
            <Input id="e-due" type="date" min={debt.issued_on} {...form.register("dueDate")} />
          </Field>
          <Field label="Izoh" htmlFor="e-desc" error={errors.description?.message}>
            <Textarea id="e-desc" rows={3} {...form.register("description")} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Bekor qilish
            </Button>
            <Button type="submit" loading={pending}>
              Saqlash
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
