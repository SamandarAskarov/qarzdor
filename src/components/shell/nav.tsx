"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Dialog as D } from "radix-ui";
import {
  BarChart3,
  Bell,
  CreditCard,
  HandCoins,
  LayoutDashboard,
  Menu,
  ReceiptText,
  Settings,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand";

export type NavKey =
  | "dashboard" | "customers" | "debts" | "payments" | "reports"
  | "notifications" | "team" | "subscription" | "settings";

const ITEMS: { key: NavKey; href: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "dashboard", href: "/dashboard", label: "Bosh sahifa", icon: LayoutDashboard },
  { key: "customers", href: "/dashboard/customers", label: "Mijozlar", icon: Users },
  { key: "debts", href: "/dashboard/debts", label: "Qarzdorliklar", icon: ReceiptText },
  { key: "payments", href: "/dashboard/payments", label: "Toʻlovlar", icon: HandCoins },
  { key: "reports", href: "/dashboard/reports", label: "Hisobotlar", icon: BarChart3 },
  { key: "notifications", href: "/dashboard/notifications", label: "Eslatmalar", icon: Bell },
  { key: "team", href: "/dashboard/team", label: "Jamoa", icon: UsersRound },
  { key: "subscription", href: "/dashboard/subscription", label: "Obuna", icon: CreditCard },
  { key: "settings", href: "/dashboard/settings", label: "Sozlamalar", icon: Settings },
];

function isActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === "/dashboard" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ allowed, onNavigate }: { allowed: NavKey[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Asosiy menyu">
      {ITEMS.filter((i) => allowed.includes(i.key)).map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-white/10 text-white" : "text-navy-100/75 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className="size-4 shrink-0" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ allowed, companyName }: { allowed: NavKey[]; companyName: string }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-navy-900 px-3 py-5 lg:flex">
      <div className="px-3">
        <Logo inverted href="/dashboard" />
        <p className="mt-3 truncate text-xs text-navy-100/60" title={companyName}>
          {companyName}
        </p>
      </div>
      <div className="mt-6 flex-1 overflow-y-auto">
        <NavLinks allowed={allowed} />
      </div>
    </aside>
  );
}

export function MobileNav({ allowed, companyName }: { allowed: NavKey[]; companyName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger className="rounded-md p-2 text-foreground hover:bg-muted lg:hidden" aria-label="Menyuni ochish">
        <Menu className="size-5" />
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-navy-950/50 lg:hidden" />
        <D.Content className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-navy-900 px-3 py-5 shadow-pop focus:outline-none lg:hidden">
          <D.Title className="sr-only">Menyu</D.Title>
          <D.Description className="sr-only">Asosiy boʻlimlar</D.Description>
          <div className="flex items-center justify-between px-3">
            <Logo inverted href="/dashboard" />
            <D.Close className="rounded-md p-1 text-white/70 hover:text-white" aria-label="Yopish">
              <X className="size-5" />
            </D.Close>
          </div>
          <p className="mt-3 truncate px-3 text-xs text-navy-100/60">{companyName}</p>
          <div className="mt-6 flex-1 overflow-y-auto">
            <NavLinks allowed={allowed} onNavigate={() => setOpen(false)} />
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
