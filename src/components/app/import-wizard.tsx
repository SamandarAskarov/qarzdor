"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, FileUp } from "lucide-react";
import { importCustomersAction, parseImportFileAction, type ParsedFile } from "@/app/actions/import";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormError, Label, NativeSelect } from "@/components/ui/form-controls";
import { Badge, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { guessMapping, IMPORT_FIELDS, validateImportRows, type ColumnMapping } from "@/lib/import";

type Step = "upload" | "map" | "done";

export function ImportWizard() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<ParsedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const results = useMemo(() => (file ? validateImportRows(file.rows, mapping) : []), [file, mapping]);
  const valid = results.filter((r) => r.status === "valid");
  const invalid = results.filter((r) => r.status !== "valid");
  const mappedName = mapping.fullName !== undefined;

  function upload(form: HTMLFormElement) {
    setError(null);
    const fd = new FormData(form);
    startTransition(async () => {
      const res = await parseImportFileAction(fd);
      if (!res.ok || !res.data) {
        setError(res.ok ? "Faylni oʻqib boʻlmadi." : res.error);
        return;
      }
      setFile(res.data);
      setMapping(guessMapping(res.data.headers));
      setStep("map");
    });
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await importCustomersAction(valid.map((r) => r.data));
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSummary(res.message ?? "Import yakunlandi");
      toast.success(res.message ?? "Import yakunlandi");
      setStep("done");
      router.refresh();
    });
  }

  if (step === "done") {
    return (
      <Card>
        <CardContent className="flex flex-col items-center p-10 text-center">
          <CheckCircle2 className="size-10 text-accent" />
          <p className="mt-3 text-lg font-semibold">{summary}</p>
          <div className="mt-6 flex gap-2">
            <Button onClick={() => router.push("/dashboard/customers")}>Mijozlarga oʻtish</Button>
            <Button variant="outline" onClick={() => { setStep("upload"); setFile(null); }}>
              Yana import qilish
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (step === "upload" || !file) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>1. Faylni yuklang</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormError message={error} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              upload(e.currentTarget);
            }}
            className="space-y-4"
          >
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-input bg-muted/40 px-6 py-10 text-center hover:bg-muted">
              <FileUp className="size-8 text-muted-foreground" />
              <span className="mt-2 text-sm font-medium">CSV yoki Excel (.xlsx) faylni tanlang</span>
              <span className="text-xs text-muted-foreground">2 MB gacha, birinchi qator — sarlavhalar</span>
              <input name="file" type="file" accept=".csv,.xlsx" required className="mt-4 text-sm" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <a href="/templates/mijozlar-shablon.csv" download className="text-sm text-accent hover:underline">
                CSV shablonni yuklab olish
              </a>
              <Button type="submit" loading={pending}>
                Davom etish
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>2. Ustunlarni moslang</CardTitle>
          <span className="text-sm text-muted-foreground">{file.rows.length} ta qator</span>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {IMPORT_FIELDS.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`map-${f.key}`}>
                {f.label}
                {f.required && <span className="text-danger">*</span>}
              </Label>
              <NativeSelect
                id={`map-${f.key}`}
                value={mapping[f.key] ?? ""}
                onChange={(e) =>
                  setMapping((m) => ({ ...m, [f.key]: e.target.value === "" ? undefined : Number(e.target.value) }))
                }
              >
                <option value="">— tanlanmagan —</option>
                {file.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. Tekshirish</CardTitle>
          <div className="flex gap-2">
            <Badge tone="success">{valid.length} ta toʻgʻri</Badge>
            {invalid.length > 0 && <Badge tone="danger">{invalid.length} ta xato</Badge>}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {file.truncated && (
            <p className="text-sm text-warning">Faqat birinchi 2000 qator koʻrib chiqiladi. Qolganini alohida fayl bilan yuklang.</p>
          )}
          {!mappedName && <FormError message="“F.I.Sh.” ustunini tanlang." />}
          {mappedName && (
            <div className="max-h-96 overflow-auto rounded-lg border border-border">
              <Table>
                <THead>
                  <tr>
                    <TH className="w-14">#</TH>
                    <TH>F.I.Sh.</TH>
                    <TH>Telefon</TH>
                    <TH>Holat</TH>
                  </tr>
                </THead>
                <TBody>
                  {results.slice(0, 200).map((r) => (
                    <TR key={r.rowNumber}>
                      <TD className="tabular text-muted-foreground">{r.rowNumber}</TD>
                      <TD>{r.data?.fullName ?? <span className="text-muted-foreground">—</span>}</TD>
                      <TD className="tabular">{r.data?.phone ?? "—"}</TD>
                      <TD>
                        {r.status === "valid" ? (
                          <Badge tone="success">Tayyor</Badge>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-danger">
                            <AlertCircle className="size-3.5" /> {r.errors?.join("; ")}
                          </span>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
          <FormError message={error} />
          <p className="text-xs text-muted-foreground">
            Bazada mavjud telefon raqamli mijozlar takroran qoʻshilmaydi. Xato qatorlar saqlanmaydi.
          </p>
          <div className="flex justify-between gap-2">
            <Button variant="outline" onClick={() => { setStep("upload"); setFile(null); setError(null); }}>
              Orqaga
            </Button>
            <Button variant="accent" disabled={!mappedName || valid.length === 0} loading={pending} onClick={confirm}>
              {valid.length} ta mijozni import qilish
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
