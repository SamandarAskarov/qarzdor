import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center">
      <Logo />
      <h1 className="mt-6 text-2xl font-semibold">Sahifa topilmadi</h1>
      <p className="max-w-sm text-sm text-muted-foreground">Siz qidirgan sahifa mavjud emas yoki unga kirish huquqingiz yoʻq.</p>
      <Button asChild>
        <Link href="/dashboard">Bosh sahifaga qaytish</Link>
      </Button>
    </div>
  );
}
