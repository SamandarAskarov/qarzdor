import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Escapes LIKE/ILIKE wildcards and PostgREST filter separators in user search input. */
export function sanitizeSearch(input: string | undefined | null): string {
  return (input ?? "")
    .trim()
    .slice(0, 80)
    .replace(/[%_\\]/g, (m) => `\\${m}`)
    .replace(/[,()*:]/g, " ");
}

export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
