import { z } from "zod";

export const yearMonthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Usa el formato AAAA-MM.");

export const dateSpanSchema = z
  .strictObject({
    start: yearMonthSchema.nullable(),
    end: yearMonthSchema.nullable(),
    ongoing: z.boolean(),
  })
  .superRefine((span, ctx) => {
    if (span.ongoing && span.end !== null) {
      ctx.addIssue({
        code: "custom",
        message: "Un período en curso no tiene fecha de fin.",
        path: ["end"],
      });
    }
    if (span.start !== null && span.end !== null && span.end < span.start) {
      ctx.addIssue({
        code: "custom",
        message: "La fecha de fin es anterior a la de inicio.",
        path: ["end"],
      });
    }
  });

export type DateSpan = z.infer<typeof dateSpanSchema>;

export function compareDateSpansByRecency(left: DateSpan, right: DateSpan): number {
  const byGroup = recencyGroup(left) - recencyGroup(right);
  if (byGroup !== 0) {
    return byGroup;
  }
  const byPrimary = compareYearMonthDesc(recencyPrimary(left), recencyPrimary(right));
  if (byPrimary !== 0) {
    return byPrimary;
  }
  return compareYearMonthDesc(left.start, right.start);
}

export function sortByRecency<T extends { readonly span: DateSpan }>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const bySpan = compareDateSpansByRecency(left.item.span, right.item.span);
      return bySpan === 0 ? left.index - right.index : bySpan;
    })
    .map((entry) => entry.item);
}

function recencyGroup(span: DateSpan): number {
  if (span.ongoing) {
    return 0;
  }
  if (span.end !== null || span.start !== null) {
    return 1;
  }
  return 2;
}

function recencyPrimary(span: DateSpan): string | null {
  if (span.ongoing) {
    return span.start;
  }
  return span.end ?? span.start;
}

function compareYearMonthDesc(left: string | null, right: string | null): number {
  if (left === right) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  return right.localeCompare(left);
}
