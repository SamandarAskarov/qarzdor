import type { Metadata } from "next";
import { PricingCards } from "@/components/marketing/pricing-cards";

export const metadata: Metadata = { title: "Narxlar" };

const COMPARE: [string, string, string, string][] = [
  ["Mijozlar soni", "100 tagacha", "Cheksiz", "Cheksiz"],
  ["Qarz va toʻlovlarni hisobga olish", "✓", "✓", "✓"],
  ["Asosiy hisobotlar", "✓", "✓", "✓"],
  ["CSV eksport", "✓", "✓", "✓"],
  ["Telegram eslatmalar", "—", "✓", "✓"],
  ["Excel import / eksport", "—", "✓", "✓"],
  ["Kengaytirilgan hisobotlar (aging, reyting)", "—", "✓", "✓"],
  ["Xodimlar", "—", "3 tagacha", "10 tagacha"],
  ["Bir nechta filial", "—", "—", "Tez kunda"],
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <h1 className="text-center text-3xl font-semibold tracking-tight sm:text-4xl">Narxlar</h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
        Biznesingiz hajmiga mos tarifni tanlang. Narxlar oylik, soʻmda koʻrsatilgan.
      </p>
      <div className="mt-12">
        <PricingCards />
      </div>

      <div className="mt-16 overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left">
              <th className="px-5 py-3 font-medium">Imkoniyat</th>
              <th className="px-5 py-3 font-medium">START</th>
              <th className="px-5 py-3 font-medium">BUSINESS</th>
              <th className="px-5 py-3 font-medium">PRO</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {COMPARE.map(([label, ...cells]) => (
              <tr key={label}>
                <td className="px-5 py-3">{label}</td>
                {cells.map((c, i) => (
                  <td key={i} className={`px-5 py-3 ${c === "—" ? "text-muted-foreground" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Toʻlov hozircha bank oʻtkazmasi yoki naqd pul orqali. Click va Payme tez orada.
      </p>
    </div>
  );
}
