"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Send } from "lucide-react";
import { createTelegramLinkAction, sendReminderAction } from "@/app/actions/telegram";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form-controls";
import type { ReminderType } from "@/lib/domain";

export function TelegramLinkButton({ customerId, relink }: { customerId: string; relink?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <FormError message={error} />
      {link ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Bu havolani mijozga yuboring (SMS, WhatsApp yoki shaxsan). Mijoz havolani ochib, <b>Start</b> tugmasini bossa — eslatmalarga
            rozilik bildirgan boʻladi. Havola 7 kun amal qiladi va bir marta ishlatiladi.
          </p>
          <div className="flex gap-2">
            <input readOnly value={link} className="h-9 flex-1 rounded-md border border-input bg-muted px-2 text-xs" aria-label="Ulanish havolasi" />
            <Button
              size="sm"
              variant="outline"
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
        <Button
          variant="outline"
          size="sm"
          loading={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const res = await createTelegramLinkAction(customerId);
              if (!res.ok) setError(res.error);
              else setLink(res.data?.link ?? null);
            })
          }
        >
          <Send /> {relink ? "Yangi havola yaratish" : "Ulanish havolasini yaratish"}
        </Button>
      )}
    </div>
  );
}

export function SendReminderButton({
  debtId,
  type,
  preview,
}: {
  debtId: string;
  type: ReminderType;
  preview: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Send /> Eslatma yuborish
        </Button>
      </DialogTrigger>
      <DialogContent title="Telegram eslatma" description="Mijozga quyidagi xabar yuboriladi">
        <div className="space-y-4">
          <FormError message={error} />
          <pre className="whitespace-pre-wrap rounded-lg bg-muted p-4 font-sans text-sm">{preview}</pre>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Bekor qilish
            </Button>
            <Button
              variant="accent"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await sendReminderAction({ debtId, type });
                  if (!res.ok) {
                    setError(res.error);
                    router.refresh();
                    return;
                  }
                  toast.success(res.message ?? "Yuborildi");
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              <Send /> Yuborish
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
