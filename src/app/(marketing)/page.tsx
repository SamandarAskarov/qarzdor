import Link from "next/link";
import {
  AlarmClock,
  BarChart3,
  BookX,
  Calculator,
  FileSpreadsheet,
  HandCoins,
  ListChecks,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { ProductPreview } from "@/components/marketing/product-preview";

const PAINS = [
  { icon: BookX, title: "Daftar va Excel’da chalkashlik", text: "Kim qancha qarzdorligini topish uchun daftarni varaqlash kerak boʻladi." },
  { icon: Calculator, title: "Qisman toʻlovlar yoʻqoladi", text: "Boʻlib-boʻlib toʻlangan summalarni qoʻlda hisoblashda xato ketadi." },
  { icon: AlarmClock, title: "Muddati oʻtgan qarzlar unutiladi", text: "Kechikkan toʻlovlar vaqtida koʻrinmaydi va pul aylanmadan chiqib ketadi." },
  { icon: Users, title: "Xodimlar xatosi", text: "Bir nechta odam yozganda kim, qachon, nima kiritgani nomaʼlum qoladi." },
];

const FEATURES = [
  { icon: Users, title: "Mijozlar bazasi", text: "Telefon, manzil va izohlar bilan. Ism yoki raqam boʻyicha tezkor qidiruv." },
  { icon: Wallet, title: "Qarzlar va qoldiq", text: "Har bir qarz boʻyicha asl summa, toʻlangan va qolgan qism avtomatik hisoblanadi." },
  { icon: HandCoins, title: "Toʻlovlar tarixi", text: "Toʻliq va qisman toʻlovlar. Ortiqcha toʻlov va takroriy kiritishdan himoya." },
  { icon: AlarmClock, title: "Muddat nazorati", text: "Muddati oʻtgan va yaqinlashayotgan qarzlar bosh sahifada darhol koʻrinadi." },
  { icon: Send, title: "Telegram eslatmalar", text: "Rozilik bergan mijozlarga toʻlov eslatmasi Telegram orqali yuboriladi." },
  { icon: BarChart3, title: "Hisobotlar", text: "Oylik yigʻimlar, mijozlar reytingi va qarzlar yoshi (1–7, 8–30, 31–60, 60+ kun)." },
  { icon: FileSpreadsheet, title: "Excel import / eksport", text: "Mavjud roʻyxatni Excel’dan koʻchiring, hisobotlarni CSV va Excel’da yuklab oling." },
  { icon: ShieldCheck, title: "Jamoa va xavfsizlik", text: "Xodimlar uchun rollar, har bir amal audit jurnalida. Maʼlumotlaringiz faqat sizga koʻrinadi." },
];

const FAQ = [
  {
    q: "QARZDOR kimlar uchun?",
    a: "Mahsulotni nasiyaga sotadigan har qanday biznes uchun: ulgurji savdo, qurilish mollari, avto ehtiyot qismlar, kiyim-kechak doʻkonlari va boshqalar.",
  },
  {
    q: "Sinov muddati qancha?",
    a: "Roʻyxatdan oʻtgach, 14 kun davomida BUSINESS tarifining barcha imkoniyatlaridan bepul foydalanasiz. Karta talab qilinmaydi.",
  },
  {
    q: "Telegram eslatmalar qanday ishlaydi?",
    a: "Telegram qoidalariga koʻra bot faqat oʻzi bilan suhbat boshlagan foydalanuvchiga yoza oladi. Siz mijozga shaxsiy havola yuborasiz, mijoz botni ishga tushirib rozilik beradi. Mijoz istalgan vaqtda /stop bilan eslatmalarni oʻchirishi mumkin.",
  },
  {
    q: "Maʼlumotlarim xavfsizmi?",
    a: "Har bir biznes maʼlumotlari maʼlumotlar bazasi darajasida ajratilgan — boshqa kompaniyalar ularni koʻra olmaydi. Toʻlovlar oʻchirilmaydi, faqat sabab koʻrsatilib bekor qilinadi va audit jurnaliga yoziladi.",
  },
  {
    q: "Obuna muddati tugasa nima boʻladi?",
    a: "Maʼlumotlaringiz oʻchirilmaydi. Tizim koʻrish rejimiga oʻtadi — obunani yangilaganingizdan soʻng ishni davom ettirasiz.",
  },
  {
    q: "Qanday toʻlash mumkin?",
    a: "Hozircha bank oʻtkazmasi yoki naqd pul orqali — toʻlov tasdiqlangach obuna faollashtiriladi. Click va Payme orqali online toʻlov tez orada qoʻshiladi.",
  },
];

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-2 lg:pt-20">
        <div>
          <p className="mb-4 inline-flex rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground">
            Nasiya savdo qiluvchi bizneslar uchun
          </p>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-navy-900 sm:text-5xl">
            Qarzdorlikni nazorat qilish endi oson.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Mijozlaringiz qarzini, toʻlovlarini va muddati oʻtgan summalarni bitta qulay tizimda boshqaring.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="accent">
              <Link href="/register">Bepul boshlash</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="#demo">Demo koʻrish</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">14 kun bepul · Karta talab qilinmaydi</p>
        </div>
        <div id="demo" className="scroll-mt-24">
          <ProductPreview />
        </div>
      </section>

      {/* Pain points */}
      <section className="border-y border-border bg-surface py-16">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Tanish muammolarmi?</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Koʻp bizneslar qarzlarni hali ham daftar, Excel yoki Telegram xabarlarida yuritadi.
          </p>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PAINS.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <div className="mb-3 inline-flex rounded-lg bg-danger-soft p-2 text-danger">
                  <Icon className="size-5" />
                </div>
                <p className="font-medium">{title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="qanday" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">QARZDOR qanday ishlaydi</h2>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            { icon: UserPlus, title: "Mijozni qoʻshing.", text: "Bittalab yoki Excel faylidan bir necha soniyada." },
            { icon: ListChecks, title: "Qarz va toʻlovlarni kiriting.", text: "Qisman toʻlovlar avtomatik ravishda qoldiqdan ayiriladi." },
            { icon: BarChart3, title: "Qarzdorlikni avtomatik nazorat qiling.", text: "Muddati oʻtganlar, jami qarz va yigʻimlar doimo koʻz oldingizda." },
          ].map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="rounded-2xl border border-border bg-surface p-7 shadow-card">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-navy-900 text-sm font-semibold text-white">{i + 1}</span>
                <Icon className="size-5 text-accent" />
              </div>
              <p className="mt-5 text-lg font-semibold">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="imkoniyatlar" className="scroll-mt-20 border-y border-border bg-surface py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Asosiy imkoniyatlar</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Ortiqcha narsa yoʻq — faqat qarzlarni tartibda saqlash uchun kerakli vositalar.</p>
          <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <Icon className="size-5 text-navy-700" />
                <p className="mt-3 font-medium">{title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Preview */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="grid items-center gap-12 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Bir qarashda butun manzara</h2>
            <p className="mt-3 text-muted-foreground">
              Bosh sahifada jami qarzdorlik, muddati oʻtgan summalar, bugungi va oylik tushumlar, eng katta qarzdorlar va yaqinlashayotgan
              muddatlar — barchasi haqiqiy maʼlumotlaringiz asosida hisoblanadi.
            </p>
            <Button asChild className="mt-6">
              <Link href="/register">Hoziroq sinab koʻring</Link>
            </Button>
          </div>
          <div className="lg:col-span-3">
            <ProductPreview />
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="narxlar" className="scroll-mt-20 border-y border-border bg-background py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">Oddiy va shaffof narxlar</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">Barcha tariflarda 14 kunlik bepul sinov muddati.</p>
          <div className="mt-12">
            <PricingCards />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="savollar" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-20">
        <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">Koʻp beriladigan savollar</h2>
        <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-surface">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {f.q}
                <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-5 pb-20">
        <div className="mx-auto max-w-6xl rounded-3xl bg-navy-900 px-8 py-14 text-center text-white">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Mijozlaringiz qarzini endi hech qachon unutmang.</h2>
          <p className="mx-auto mt-3 max-w-xl text-navy-100/80">Bir necha daqiqada sozlang va bugundan nazoratni qoʻlga oling.</p>
          <Button asChild size="lg" variant="accent" className="mt-8">
            <Link href="/register">Bepul boshlash</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
