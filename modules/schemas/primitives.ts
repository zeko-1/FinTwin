import { z } from "zod";

export const HORIZON_MONTHS = 6;
export const MAX_INPUT_HALALAS = 100_000_000_000; // SAR 1 billion; bounds individual inputs, not projected totals.

export const halalasSchema = z.int();
export const amountSchema = halalasSchema.min(1).max(MAX_INPUT_HALALAS);
export const monthSchema = z.int().min(1).max(HORIZON_MONTHS);

export const idSchema = z
  .string()
  .max(80)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/);
export const directionSchema = z.enum(["receipt", "payment"]);

export function nonBlankText(maxLength: number) {
  return z
    .string()
    .min(1)
    .max(maxLength)
    .refine((value) => /\S/u.test(value));
}

function inCalendarRange(date: string) {
  return date >= "1900-01-01" && date <= "2199-12-31";
}

export const dateSchema = z.iso.date().refine(inCalendarRange);
export const timestampSchema = z.iso
  .datetime({ offset: true })
  .max(40)
  .refine((value) => inCalendarRange(value.slice(0, 10)));
