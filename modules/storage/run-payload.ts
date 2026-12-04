import { z } from "zod";
import { planResultSchema, runResultSchema } from "@/modules/schemas";
import type { PlanResult, RunResult } from "@/modules/schemas";
import {
  amountSchema,
  dateSchema,
  directionSchema,
  HORIZON_MONTHS,
  idSchema,
  monthSchema,
  nonBlankText,
} from "@/modules/schemas/primitives";

// Stay well below the database JSONB limit even with binary overhead. Small
// runs retain the original shape. Neither format changes the domain result.
const PACK_AT_BYTES = 256 * 1024;
const MAX_EXPANDED_ENTRIES = 300_000;
const MAX_RECORDS = 10_000;
const format = "fintwin-run-v1";
const indexSchema = z
  .int()
  .min(0)
  .max(MAX_RECORDS - 1);
const movementSchema = z.tuple([
  idSchema,
  nonBlankText(160),
  amountSchema,
  directionSchema,
]);
const flagSchema = z.tuple([
  idSchema,
  dateSchema,
  z.enum(["onOrBeforeAsOf", "rolledForward", "outsideWindow"]),
  monthSchema.nullable(),
]);
const packedPlanSchema = z.strictObject({
  ...planResultSchema.unwrap().shape,
  drivers: z.tuple([monthSchema.nullable(), indexSchema]),
  breaches: z
    .array(z.strictObject({ month: monthSchema, drivers: indexSchema }))
    .max(HORIZON_MONTHS)
    .optional(),
  windowFlags: indexSchema,
});
const optionShape = {
  ...runResultSchema.unwrap().shape.options.unwrap().element.unwrap().shape,
  plan: packedPlanSchema,
};
const packedSchema = z.strictObject({
  format: z.literal(format),
  movements: z.array(movementSchema).max(MAX_RECORDS),
  flags: z.array(flagSchema).max(MAX_RECORDS),
  sequences: z
    .array(z.string().max(MAX_RECORDS * 5))
    .max(9 * (HORIZON_MONTHS + 2)),
  run: z.strictObject({
    ...runResultSchema.unwrap().shape,
    baseline: packedPlanSchema,
    tested: packedPlanSchema,
    options: z.array(z.strictObject(optionShape)).max(HORIZON_MONTHS),
    recommended: z
      .strictObject({ movableMonth: monthSchema, plan: packedPlanSchema })
      .nullable(),
  }),
});

export type RunPayload = RunResult | z.infer<typeof packedSchema>;
type PackedPlan = z.infer<typeof packedPlanSchema>;

// Read only an untrusted tenant hint before authenticating and expanding.
export function runPayloadCompanyId(input: unknown): unknown {
  if (input === null || typeof input !== "object") return undefined;
  const header = "format" in input && "run" in input ? input.run : input;
  return header !== null && typeof header === "object" && "companyId" in header
    ? header.companyId
    : undefined;
}

function catalog<T>(keyFor: (value: T) => string) {
  const values: T[] = [];
  const indices = new Map<string, number>();
  return {
    values,
    add(value: T) {
      const key = keyFor(value);
      const existing = indices.get(key);
      if (existing !== undefined) return existing;
      const index = values.push(value) - 1;
      indices.set(key, index);
      return index;
    },
  };
}

export function packRunForWrite(run: RunResult): RunPayload {
  if (new TextEncoder().encode(JSON.stringify(run)).byteLength < PACK_AT_BYTES)
    return run;

  const movements = catalog<z.infer<typeof movementSchema>>(JSON.stringify);
  const flags = catalog<z.infer<typeof flagSchema>>(JSON.stringify);
  const sequences = catalog<string>((sequence) => sequence);
  const store = (indices: number[]) =>
    sequences.add(indices.map((index) => index.toString(36)).join("."));
  const drivers = (value: PlanResult["drivers"], month: number | null) =>
    store(
      value.map((row) => {
        const index = movements.add([
          row.transactionId,
          row.label,
          row.amount,
          row.direction,
        ]);
        return month === null ? index * HORIZON_MONTHS + row.month - 1 : index;
      }),
    );
  const plan = (value: PlanResult): PackedPlan => {
    const first = value.drivers[0]?.month ?? null;
    const month = value.drivers.every((row) => row.month === first)
      ? first
      : null;
    const { breaches, windowFlags, ...rest } = value;
    return {
      ...rest,
      drivers: [month, drivers(value.drivers, month)],
      ...(breaches === undefined
        ? {}
        : {
            breaches: breaches.map((breach) => ({
              month: breach.month,
              drivers: drivers(breach.drivers, breach.month),
            })),
          }),
      windowFlags: store(
        windowFlags.map((flag) =>
          flags.add([
            flag.transactionId,
            flag.expectedDate,
            flag.reason,
            flag.firstProjectedMonth,
          ]),
        ),
      ),
    };
  };

  const packedRun = {
    ...run,
    baseline: plan(run.baseline),
    tested: plan(run.tested),
    options: run.options.map((option) => ({
      ...option,
      plan: plan(option.plan),
    })),
    recommended: run.recommended && {
      ...run.recommended,
      plan: plan(run.recommended.plan),
    },
  };
  return {
    format,
    movements: movements.values,
    flags: flags.values,
    sequences: sequences.values,
    run: packedRun,
  };
}

export function readRunPayload(input: unknown): RunResult | undefined {
  if (input === null || typeof input !== "object" || !("format" in input))
    return runResultSchema.safeParse(input).data;
  const packed = packedSchema.safeParse(input).data;
  if (!packed) return;

  // Validate references before allocating domain records and cap total expansion
  // even if a forged payload reuses the same long sequence in every plan.
  let remaining = MAX_EXPANDED_ENTRIES;
  const sequences = packed.sequences.map((sequence) =>
    sequence === ""
      ? []
      : sequence
          .split(".")
          .map((token) =>
            /^[0-9a-z]{1,4}$/u.test(token) ? Number.parseInt(token, 36) : -1,
          ),
  );
  function expand<T>(
    ref: number,
    decode: (index: number) => T | undefined,
  ): T[] {
    const sequence = sequences[ref];
    if (!sequence || (remaining -= sequence.length) < 0)
      throw new RangeError("invalid_run_sequence");
    return sequence.map((index) => {
      const value = decode(index);
      if (value === undefined) throw new RangeError("invalid_run_reference");
      return value;
    });
  }
  const drivers = (sequence: number, month: number | null) =>
    expand(sequence, (index) => {
      const movement =
        packed.movements[
          month === null ? Math.floor(index / HORIZON_MONTHS) : index
        ];
      if (!movement) return;
      const [transactionId, label, amount, direction] = movement;
      return {
        transactionId,
        label,
        amount,
        direction,
        month: month ?? (index % HORIZON_MONTHS) + 1,
      };
    });
  const plan = (value: PackedPlan): PlanResult => {
    const { breaches, ...rest } = value;
    return {
      ...rest,
      drivers: drivers(value.drivers[1], value.drivers[0]),
      ...(breaches === undefined
        ? {}
        : {
            breaches: breaches.map((breach) => ({
              month: breach.month,
              drivers: drivers(breach.drivers, breach.month),
            })),
          }),
      windowFlags: expand(value.windowFlags, (index) => {
        const flag = packed.flags[index];
        if (!flag) return;
        const [transactionId, expectedDate, reason, firstProjectedMonth] = flag;
        return { transactionId, expectedDate, reason, firstProjectedMonth };
      }),
    };
  };

  const run = packed.run;
  try {
    return runResultSchema.safeParse({
      ...run,
      baseline: plan(run.baseline),
      tested: plan(run.tested),
      options: run.options.map((option) => ({
        ...option,
        plan: plan(option.plan),
      })),
      recommended: run.recommended && {
        ...run.recommended,
        plan: plan(run.recommended.plan),
      },
    }).data;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return undefined;
  }
}
