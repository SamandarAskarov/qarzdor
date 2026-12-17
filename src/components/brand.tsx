import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, inverted = false, href = "/" }: { className?: string; inverted?: boolean; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)} aria-label="QARZDOR bosh sahifa">
      <span
        className={cn(
          "grid size-8 place-items-center rounded-lg text-sm font-bold",
          inverted ? "bg-white text-navy-900" : "bg-navy-900 text-white",
        )}
        aria-hidden
      >
        Q
      </span>
      <span className={cn("text-[15px] tracking-[0.08em]", inverted ? "text-white" : "text-navy-900")}>QARZDOR</span>
    </Link>
  );
}
