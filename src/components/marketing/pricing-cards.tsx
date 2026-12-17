import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { PLAN_ORDER, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { cn } from "@/lib/utils";

export function PricingCards() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {PLAN_ORDER.map((code) => {
        const p = PLANS[code];
        const featured = code === "business";
        return (
          <div
            key={code}
            className={cn(
              "relative flex flex-col rounded-2xl border bg-surface p-7 shadow-card",
              featured ? "border-navy-900 ring-1 ring-navy-900" : "border-border",
            )}
          >
            {featured && (
              <span className="absolute -top-3 left-7 rounded-full bg-navy-900 px-3 py-1 text-xs font-medium text-white">
                Eng mos tanlov
              </span>
            )}
            <p className="text-sm font-semibold tracking-[0.08em]">{p.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{p.tagline}</p>
            <p className="mt-6 text-3xl font-semibold tracking-tight">
              {formatMoney(p.priceMonthly)}
              <span className="text-base font-normal text-muted-foreground"> / oy</span>
            </p>
            <ul className="mt-6 flex-1 space-y-3 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                  {f}
                </li>
              ))}
            </ul>
            <Button asChild className="mt-8" variant={featured ? "default" : "outline"}>
              <Link href="/register">{TRIAL_DAYS} kun bepul sinash</Link>
            </Button>
          </div>
        );
      })}
    </div>
  );
}
