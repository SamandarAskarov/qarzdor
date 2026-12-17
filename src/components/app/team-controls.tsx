"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy, UserPlus } from "lucide-react";
import { changeMemberRoleAction, inviteMemberAction } from "@/app/actions/team";
import { requestPlanChangeAction } from "@/app/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, Input, NativeSelect } from "@/components/ui/form-controls";
import { inviteSchema } from "@/lib/validation";

export function InviteDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm({ resolver: zodResolver(inviteSchema), defaultValues: { email: "", role: "employee" as const } });

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = await inviteMemberAction(values);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setLink(res.data?.link ?? null);
      router.refresh();
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setLink(null);
          setError(null);
          form.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Xodim taklif qilish
        </Button>
      </DialogTrigger>
      <DialogContent title="Xodim taklif qilish" description="Taklif havolasi 7 kun amal qiladi">
        {link ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Ushbu havolani xodimga yuboring. U shu email bilan roʻyxatdan oʻtib, havolani ochishi kerak.
            </p>
            <div className="flex gap-2">
              <input readOnly value={link} className="h-9 flex-1 rounded-md border border-input bg-muted px-2 text-xs" aria-label="Taklif havolasi" />
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(link);
                  toast.success("Havola nusxalandi");
                }}
              >
                <Copy /> Nusxalash
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />
            <Field label="Email" htmlFor="inv-email" error={form.formState.errors.email?.message} required>
              <Input id="inv-email" type="email" {...form.register("email")} />
            </Field>
            <Field label="Rol" htmlFor="inv-role" hint="Administrator — mijoz, qarz, toʻlov va hisobotlar. Xodim — faqat qoʻshish va toʻlov qabul qilish.">
              <NativeSelect id="inv-role" {...form.register("role")}>
                <option value="employee">Xodim</option>
                <option value="admin">Administrator</option>
              </NativeSelect>
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" loading={pending}>
                Havola yaratish
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RoleSelect({ userId, role }: { userId: string; role: "admin" | "employee" }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <NativeSelect
      aria-label="Rol"
      defaultValue={role}
      disabled={pending}
      className="h-8 w-40 text-xs"
      onChange={(e) =>
        startTransition(async () => {
          const res = await changeMemberRoleAction(userId, e.target.value);
          if (!res.ok) toast.error(res.error);
          else toast.success(res.message ?? "Saqlandi");
          router.refresh();
        })
      }
    >
      <option value="admin">Administrator</option>
      <option value="employee">Xodim</option>
    </NativeSelect>
  );
}

export function RequestPlanButton({ plan, label, variant }: { plan: string; label: string; variant?: "default" | "outline" | "accent" }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={variant ?? "outline"}
      className="w-full"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await requestPlanChangeAction(plan);
          if (!res.ok) toast.error(res.error);
          else toast.success(res.message ?? "Soʻrov yuborildi", { duration: 8000 });
          router.refresh();
        })
      }
    >
      {label}
    </Button>
  );
}
