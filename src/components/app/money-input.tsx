"use client";

import * as React from "react";
import { Input } from "@/components/ui/form-controls";
import { formatNumber } from "@/lib/format";

/** Text input that groups digits as the user types ("12 500 000"). */
export const MoneyInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function MoneyInput({ onChange, ...props }, ref) {
    return (
      <div className="relative">
        <Input
          ref={ref}
          inputMode="numeric"
          autoComplete="off"
          className="tabular pr-14"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 13);
            e.target.value = digits ? formatNumber(digits).replace(/ /g, " ") : "";
            onChange?.(e);
          }}
          {...props}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">soʻm</span>
      </div>
    );
  },
);
