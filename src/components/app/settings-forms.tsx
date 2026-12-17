"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateProfileAction, updateReminderSettingsAction } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, NativeSelect } from "@/components/ui/form-controls";

export function ProfileForm({ fullName }: { fullName: string }) {
  const router = useRouter();
  const [name, setName] = useState(fullName);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateProfileAction({ fullName: name });
          if (!res.ok) setError(res.error);
          else {
            setError(null);
            toast.success(res.message ?? "Saqlandi");
            router.refresh();
          }
        });
      }}
    >
      <Field label="Ismingiz" htmlFor="profile-name" className="flex-1" error={error ?? undefined}>
        <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={120} required />
      </Field>
      <Button type="submit" loading={pending}>
        Saqlash
      </Button>
    </form>
  );
}

export function ReminderSettingsForm({
  autoReminders,
  daysBefore,
  disabled,
}: {
  autoReminders: boolean;
  daysBefore: number;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(autoReminders);
  const [days, setDays] = useState(daysBefore);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateReminderSettingsAction({ autoReminders: enabled, reminderDaysBefore: days });
          if (!res.ok) setError(res.error);
          else {
            setError(null);
            toast.success(res.message ?? "Saqlandi");
            router.refresh();
          }
        });
      }}
    >
      <FormError message={error} />
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-emerald-600"
          checked={enabled}
          disabled={disabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        <span>
          <span className="font-medium">Avtomatik eslatmalarni yoqish</span>
          <span className="block text-muted-foreground">
            Har kuni soat 09:00 da (Toshkent) rozilik bergan mijozlarga muddatdan oldin va kechikkanda (1, 3, 7 kun va keyin har hafta) eslatma
            yuboriladi. Bir qarz boʻyicha kuniga bittadan ortiq yuborilmaydi.
          </span>
        </span>
      </label>
      <Field label="Muddatdan necha kun oldin" htmlFor="days-before" className="max-w-xs">
        <NativeSelect id="days-before" value={days} disabled={disabled} onChange={(e) => setDays(Number(e.target.value))}>
          {[0, 1, 2, 3, 5, 7].map((d) => (
            <option key={d} value={d}>
              {d === 0 ? "Muddat kuni" : `${d} kun oldin`}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Button type="submit" loading={pending} disabled={disabled}>
        Saqlash
      </Button>
    </form>
  );
}
