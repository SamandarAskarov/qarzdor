import { Input, NativeSelect } from "@/components/ui/form-controls";
import { RANGE_LABELS, type DateRange, type RangePreset } from "@/lib/date-range";

/** Date-range controls for GET filter forms (custom dates apply when "Boshqa davr" is chosen). */
export function RangeFilter({ range, presets }: { range: DateRange; presets: RangePreset[] }) {
  return (
    <>
      <NativeSelect name="range" defaultValue={range.preset} aria-label="Davr" className="md:w-44">
        {presets.map((p) => (
          <option key={p} value={p}>
            {RANGE_LABELS[p]}
          </option>
        ))}
      </NativeSelect>
      <div className="flex items-center gap-1.5">
        <Input type="date" name="from" defaultValue={range.preset === "custom" ? (range.from ?? "") : ""} aria-label="Sanadan" className="md:w-40" />
        <span className="text-muted-foreground">—</span>
        <Input type="date" name="to" defaultValue={range.preset === "custom" ? (range.to ?? "") : ""} aria-label="Sanagacha" className="md:w-40" />
      </div>
    </>
  );
}
