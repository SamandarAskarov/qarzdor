"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatMoney } from "@/lib/format";

export interface MonthlyPoint {
  label: string;
  debts: number;
  payments: number;
}

const NAVY = "#1f3157";
const EMERALD = "#059669";

export function MonthlyChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <div className="h-72 w-full" role="img" aria-label="Oylik qarzlar va toʻlovlar diagrammasi">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={4} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e3e6eb" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} tick={{ fill: "#60646c" }} />
          <YAxis
            tickFormatter={(v: number) => formatCompact(v)}
            tickLine={false}
            axisLine={false}
            fontSize={12}
            width={64}
            tick={{ fill: "#60646c" }}
          />
          <Tooltip
            cursor={{ fill: "#f0f2f5" }}
            formatter={(value, name) => [formatMoney(Number(value)), name === "debts" ? "Berilgan qarzlar" : "Toʻlovlar"]}
            contentStyle={{ borderRadius: 8, border: "1px solid #e3e6eb", fontSize: 13 }}
          />
          <Legend
            formatter={(v: string) => (v === "debts" ? "Berilgan qarzlar" : "Toʻlovlar")}
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12 }}
          />
          <Bar dataKey="debts" fill={NAVY} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="payments" fill={EMERALD} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AgingChart({ data }: { data: { label: string; amount: number }[] }) {
  const colors = ["#f59e0b", "#ea7a1a", "#e0573a", "#c0303a"];
  return (
    <div className="space-y-3">
      {data.map((d, i) => {
        const max = Math.max(...data.map((x) => x.amount), 1);
        return (
          <div key={d.label}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="text-muted-foreground">{d.label}</span>
              <span className="tabular font-medium">{formatMoney(d.amount)}</span>
            </div>
            <div className="h-2 rounded-full bg-muted">
              <div className="h-2 rounded-full" style={{ width: `${(d.amount / max) * 100}%`, background: colors[i] }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
