/**
 * Static, illustrative product preview for the landing page.
 * Figures are explicitly labelled as sample data — not customer statistics.
 */
const rows = [
  { name: "Mijoz A", title: "Sement, 40 qop", amount: "4 800 000", status: "Muddati oʻtgan", tone: "bg-danger-soft text-danger" },
  { name: "Mijoz B", title: "Armatura 12 mm", amount: "2 150 000", status: "Qisman toʻlangan", tone: "bg-warning-soft text-warning" },
  { name: "Mijoz C", title: "Kafel, 30 m²", amount: "1 300 000", status: "Toʻlanmagan", tone: "bg-info-soft text-info" },
  { name: "Mijoz D", title: "Boʻyoq, 12 chelak", amount: "0", status: "Toʻlangan", tone: "bg-accent-soft text-emerald-700" },
];

export function ProductPreview() {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-pop" aria-label="Mahsulot koʻrinishi (namuna)">
      <div className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[#e5e7eb]" />
        <span className="size-2.5 rounded-full bg-[#e5e7eb]" />
        <span className="size-2.5 rounded-full bg-[#e5e7eb]" />
        <span className="ml-3 text-xs text-muted-foreground">QARZDOR · Bosh sahifa</span>
        <span className="ml-auto rounded bg-warning-soft px-2 py-0.5 text-[10px] font-medium text-warning">Namuna maʼlumotlar</span>
      </div>
      <div className="grid grid-cols-12">
        <div className="col-span-3 hidden flex-col gap-1 bg-navy-900 p-4 text-xs text-white/70 sm:flex">
          <span className="mb-3 font-semibold tracking-widest text-white">QARZDOR</span>
          {["Bosh sahifa", "Mijozlar", "Qarzdorliklar", "Toʻlovlar", "Hisobotlar"].map((x, i) => (
            <span key={x} className={i === 0 ? "rounded bg-white/10 px-2 py-1.5 text-white" : "px-2 py-1.5"}>
              {x}
            </span>
          ))}
        </div>
        <div className="col-span-12 space-y-4 p-4 sm:col-span-9 sm:p-5">
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Jami qarzdorlik", "8 250 000", ""],
              ["Muddati oʻtgan", "4 800 000", "text-danger"],
              ["Bugun tushgan", "650 000", "text-emerald-700"],
            ].map(([label, value, tone]) => (
              <div key={label} className="rounded-lg border border-border p-3">
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className={`tabular mt-1 text-sm font-semibold sm:text-base ${tone}`}>{value} soʻm</p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-border">
            {rows.map((r) => (
              <div key={r.name} className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5 text-xs last:border-0">
                <div className="min-w-0">
                  <p className="font-medium">{r.name}</p>
                  <p className="truncate text-muted-foreground">{r.title}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular hidden font-medium sm:inline">{r.amount} soʻm</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${r.tone}`}>{r.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
