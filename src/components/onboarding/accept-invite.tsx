"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptInvitationAction } from "@/app/actions/onboarding";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-controls";

export function AcceptInviteButton({ token }: { token: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <FormError message={error} />
      <Button
        variant="accent"
        className="w-full"
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await acceptInvitationAction(token);
            if (!res.ok) setError(res.error);
            else {
              router.replace("/dashboard");
              router.refresh();
            }
          })
        }
      >
        Taklifni qabul qilish
      </Button>
    </div>
  );
}
