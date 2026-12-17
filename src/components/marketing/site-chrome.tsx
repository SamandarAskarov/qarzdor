import Link from "next/link";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-muted-foreground md:flex" aria-label="Sayt menyusi">
          <Link href="/#imkoniyatlar" className="hover:text-foreground">
            Imkoniyatlar
          </Link>
          <Link href="/#qanday" className="hover:text-foreground">
            Qanday ishlaydi
          </Link>
          <Link href="/pricing" className="hover:text-foreground">
            Narxlar
          </Link>
          <Link href="/#savollar" className="hover:text-foreground">
            Savollar
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/login">Kirish</Link>
          </Button>
          <Button asChild size="sm" variant="accent">
            <Link href="/register">Bepul boshlash</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-2 md:grid-cols-4">
        <div className="sm:col-span-2">
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">
            Oʻzbekistondagi ulgurji va chakana savdo bizneslari uchun mijozlar qarzdorligini nazorat qilish tizimi.
          </p>
        </div>
        <div className="text-sm">
          <p className="font-medium">Mahsulot</p>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li>
              <Link href="/#imkoniyatlar" className="hover:text-foreground">Imkoniyatlar</Link>
            </li>
            <li>
              <Link href="/pricing" className="hover:text-foreground">Narxlar</Link>
            </li>
            <li>
              <Link href="/register" className="hover:text-foreground">Roʻyxatdan oʻtish</Link>
            </li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="font-medium">Huquqiy</p>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li>
              <Link href="/privacy" className="hover:text-foreground">Maxfiylik siyosati</Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-foreground">Foydalanish shartlari</Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border py-5 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} QARZDOR
      </div>
    </footer>
  );
}
