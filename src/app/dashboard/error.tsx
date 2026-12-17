"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center p-8 text-center">
        <div className="mb-3 rounded-full bg-danger-soft p-3 text-danger">
          <AlertTriangle className="size-6" />
        </div>
        <h2 className="text-lg font-semibold">Maʼlumotlarni yuklab boʻlmadi</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Internet aloqasini tekshiring va qayta urinib koʻring. Muammo davom etsa, biz bilan bogʻlaning.
        </p>
        <Button className="mt-5" onClick={reset}>
          Qayta urinish
        </Button>
      </CardContent>
    </Card>
  );
}
