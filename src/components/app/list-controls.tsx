import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/form-controls";

/** Plain GET form: works without JavaScript and keeps filters in the URL. */
export function FilterForm({ children, action }: { children: React.ReactNode; action: string }) {
  return (
    <form method="get" action={action} className="flex flex-col gap-2 border-b border-border p-4 md:flex-row md:flex-wrap md:items-center">
      {children}
      <Button type="submit" variant="secondary" size="default">
        Qoʻllash
      </Button>
    </form>
  );
}

export function SearchInput({ defaultValue, placeholder }: { defaultValue?: string; placeholder: string }) {
  return (
    <div className="relative md:w-72">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input name="q" type="search" defaultValue={defaultValue} placeholder={placeholder} className="pl-9" aria-label={placeholder} />
    </div>
  );
}

export function SelectFilter({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: { value: string; label: string }[];
}) {
  return (
    <NativeSelect name={name} defaultValue={value ?? ""} aria-label={label} className="md:w-48">
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </NativeSelect>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  baseHref,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  baseHref: string;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${baseHref}?${qs}` : baseHref;
  };
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted-foreground">
      <span className="tabular">
        {from}–{to} / {total}
      </span>
      <div className="flex gap-1">
        {page > 1 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={href(page - 1)} aria-label="Oldingi sahifa">
              <ChevronLeft />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled aria-label="Oldingi sahifa">
            <ChevronLeft />
          </Button>
        )}
        {page < pages ? (
          <Button asChild variant="outline" size="sm">
            <Link href={href(page + 1)} aria-label="Keyingi sahifa">
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled aria-label="Keyingi sahifa">
            <ChevronRight />
          </Button>
        )}
      </div>
    </div>
  );
}

export function pageParam(v: string | undefined): number {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : 1;
}
