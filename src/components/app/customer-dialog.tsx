"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { createCustomerAction, updateCustomerAction } from "@/app/actions/customers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/form-controls";
import { customerSchema } from "@/lib/validation";

export interface CustomerDefaults {
  id?: string;
  fullName?: string;
  phone?: string | null;
  businessName?: string | null;
  address?: string | null;
  notes?: string | null;
}

export function CustomerDialog({
  children,
  customer,
  openAfterCreate = true,
}: {
  children: React.ReactNode;
  customer?: CustomerDefaults;
  openAfterCreate?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(customer?.id);

  const form = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      fullName: customer?.fullName ?? "",
      phone: customer?.phone ?? "",
      businessName: customer?.businessName ?? "",
      address: customer?.address ?? "",
      notes: customer?.notes ?? "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = isEdit ? await updateCustomerAction(customer!.id!, values) : await createCustomerAction(values);
      if (!res.ok) {
        setError(res.error);
        if (res.fieldErrors) {
          for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as "fullName", { message: v });
        }
        return;
      }
      toast.success(res.message ?? "Saqlandi");
      setOpen(false);
      if (!isEdit) form.reset();
      const newId = res.ok && "data" in res && res.data && "id" in res.data ? (res.data as { id: string }).id : null;
      if (!isEdit && openAfterCreate && newId) router.push(`/dashboard/customers/${newId}`);
      else router.refresh();
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setError(null);
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent title={isEdit ? "Mijozni tahrirlash" : "Yangi mijoz"} description="Mijozning aloqa maʼlumotlari">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormError message={error} />
          <Field label="F.I.Sh." htmlFor="c-fullName" error={errors.fullName?.message} required>
            <Input id="c-fullName" autoFocus aria-invalid={!!errors.fullName} {...form.register("fullName")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telefon" htmlFor="c-phone" error={errors.phone?.message}>
              <Input id="c-phone" type="tel" inputMode="tel" placeholder="+998 90 123 45 67" {...form.register("phone")} />
            </Field>
            <Field label="Doʻkon / firma nomi" htmlFor="c-business" error={errors.businessName?.message}>
              <Input id="c-business" {...form.register("businessName")} />
            </Field>
          </div>
          <Field label="Manzil" htmlFor="c-address" error={errors.address?.message}>
            <Input id="c-address" {...form.register("address")} />
          </Field>
          <Field label="Izoh" htmlFor="c-notes" error={errors.notes?.message}>
            <Textarea id="c-notes" rows={3} {...form.register("notes")} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Bekor qilish
            </Button>
            <Button type="submit" loading={pending}>
              {isEdit ? "Saqlash" : "Mijozni qoʻshish"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
