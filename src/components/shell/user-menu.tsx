"use client";

import Link from "next/link";
import { DropdownMenu as M } from "radix-ui";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";

export function UserMenu({ name, email, roleLabel }: { name: string; email: string; roleLabel: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <M.Root>
      <M.Trigger className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
        <span className="grid size-8 place-items-center rounded-full bg-navy-50 text-xs font-semibold text-navy-700" aria-hidden>
          {initials || "?"}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-40 truncate font-medium leading-tight">{name}</span>
          <span className="block text-xs leading-tight text-muted-foreground">{roleLabel}</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground" />
      </M.Trigger>
      <M.Portal>
        <M.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-56 rounded-lg border border-border bg-surface p-1 shadow-pop"
        >
          <div className="px-2 py-2">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
          <M.Separator className="my-1 h-px bg-border" />
          <M.Item asChild className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-muted">
            <Link href="/dashboard/settings">
              <Settings className="size-4" /> Sozlamalar
            </Link>
          </M.Item>
          <M.Item
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-danger outline-none data-[highlighted]:bg-danger-soft"
            onSelect={() => {
              void logoutAction();
            }}
          >
            <LogOut className="size-4" /> Chiqish
          </M.Item>
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
