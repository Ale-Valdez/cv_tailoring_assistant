import { describe, expect, it } from "vitest";

import { sortByRecency, type DateSpan } from "./date-span.ts";

function span(start: string | null, end: string | null, ongoing = false): DateSpan {
  return { start, end, ongoing };
}

describe("sortByRecency", () => {
  it("pone en curso primero, después el fin más nuevo y al final el que no tiene fechas", () => {
    const undated = { id: "sin-fechas", span: span(null, null) };
    const older = { id: "2018", span: span("2016-01", "2018-06") };
    const newer = { id: "2023", span: span("2021-03", "2023-11") };
    const current = { id: "actual", span: span("2024-02", null, true) };
    const startOnly = { id: "solo-inicio", span: span("2022-05", null) };

    const sorted = sortByRecency([undated, older, startOnly, newer, current]);

    expect(sorted.map((item) => item.id)).toEqual(["actual", "2023", "solo-inicio", "2018", "sin-fechas"]);
  });

  it("desempata por inicio y conserva el orden original si las fechas son iguales", () => {
    const laterStart = { id: "b", span: span("2020-06", "2021-01") };
    const earlierStart = { id: "a", span: span("2019-01", "2021-01") };
    const sameFirst = { id: "primero", span: span(null, null) };
    const sameSecond = { id: "segundo", span: span(null, null) };
    const currentLater = { id: "curso-nuevo", span: span("2024-01", null, true) };
    const currentEarlier = { id: "curso-viejo", span: span("2020-01", null, true) };

    expect(sortByRecency([earlierStart, laterStart]).map((item) => item.id)).toEqual(["b", "a"]);
    expect(sortByRecency([sameFirst, sameSecond]).map((item) => item.id)).toEqual(["primero", "segundo"]);
    expect(sortByRecency([currentEarlier, currentLater]).map((item) => item.id)).toEqual([
      "curso-nuevo",
      "curso-viejo",
    ]);
  });

  it("deja un período en curso sin inicio antes que un empleo ya terminado", () => {
    const finished = { id: "terminado", span: span("2024-01", "2024-12") };
    const current = { id: "en-curso", span: span(null, null, true) };

    expect(sortByRecency([finished, current]).map((item) => item.id)).toEqual(["en-curso", "terminado"]);
  });
});
