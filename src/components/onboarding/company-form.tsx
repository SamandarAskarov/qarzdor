"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { createCompanyAction } from "@/app/actions/onboarding";
import { updateCompanyAction } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, NativeSelect } from "@/components/ui/form-controls";
import { BUSINESS_TYPE_LABELS } from "@/lib/domain";
import { BUSINESS_TYPES, companySchema } from "@/lib/validation";

type Defaults = Partial<{
  businessName: string;
  ownerName: string;
  phone: string;
  businessType: (typeof BUSINESS_TYPES)[number];
  language: "uz" | "ru";
  timezone: "Asia/Tashkent" | "Asia/Samarkand";
}>;

export function CompanyForm({ mode, defaults = {} }: { mode: "create" | "edit"; defaults?: Defaults }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(companySchema),
    defaultValues: {
      businessName: defaults.businessName ?? "",
      ownerName: defaults.ownerName ?? "",
      phone: defaults.phone ?? "",
      businessType: defaults.businessType ?? "wholesale",
      language: defaults.language ?? "uz",
      timezone: defaults.timezone ?? "Asia/Tashkent",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = mode === "create" ? await createCompanyAction(values) : await updateCompanyAction(values);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (mode === "create") {
        router.replace("/dashboard?welcome=1");
      } else {
        toast.success("Sozlamalar saqlandi");
      }
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Biznes nomi" htmlFor="businessName" error={errors.businessName?.message} required>
        <Input id="businessName" placeholder="Masalan: Baraka Savdo" {...form.register("businessName")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Egasining ismi" htmlFor="ownerName" error={errors.ownerName?.message} required>
          <Input id="ownerName" autoComplete="name" {...form.register("ownerName")} />
        </Field>
        <Field label="Telefon raqami" htmlFor="phone" error={errors.phone?.message} required>
          <Input id="phone" type="tel" inputMode="tel" placeholder="+998 90 123 45 67" autoComplete="tel" {...form.register("phone")} />
        </Field>
      </div>
      <Field label="Faoliyat turi" htmlFor="businessType" error={errors.businessType?.message} required>
        <NativeSelect id="businessType" {...form.register("businessType")}>
          {BUSINESS_TYPES.map((t) => (
            <option key={t} value={t}>
              {BUSINESS_TYPE_LABELS[t]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Til" htmlFor="language" hint="Interfeys hozircha oʻzbek tilida">
          <NativeSelect id="language" {...form.register("language")}>
            <option value="uz">Oʻzbekcha</option>
            <option value="ru">Ruscha (tez kunda)</option>
          </NativeSelect>
        </Field>
        <Field label="Vaqt mintaqasi" htmlFor="timezone">
          <NativeSelect id="timezone" {...form.register("timezone")}>
            <option value="Asia/Tashkent">Toshkent (UTC+5)</option>
            <option value="Asia/Samarkand">Samarqand (UTC+5)</option>
          </NativeSelect>
        </Field>
      </div>
      <Button type="submit" variant={mode === "create" ? "accent" : "default"} className={mode === "create" ? "w-full" : ""} loading={pending}>
        {mode === "create" ? "Biznes maydonini yaratish" : "Saqlash"}
      </Button>
    </form>
  );
}
