import { END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";

import { ApplicationError } from "@cv-tailor/application";
import { checkTranslation, type ConfirmedProfile } from "@cv-tailor/domain";

import { formatSchemaError, translationDraftSchema } from "./schema.ts";

export const TRANSLATE_CV_MAX_ATTEMPTS = 3;

const TranslateState = new StateSchema({
  feedback: z.string().nullable(),
  attemptsLeft: z.number(),
});

export interface CvTranslationStructurer {
  structure(input: { feedback: string | null }): Promise<unknown>;
}

const TRANSLATION_FAILED = "No se pudo traducir el CV.";

export async function runTranslateCvGraph(
  profile: ConfirmedProfile,
  structurer: CvTranslationStructurer,
): Promise<Array<{ key: string; text: string }>> {
  let accepted: Array<{ key: string; text: string }> | null = null;
  let lastProblem: unknown = null;

  const graph = new StateGraph(TranslateState)
    .addNode("translate", async (state) => {
      try {
        const draft = await structurer.structure({ feedback: state.feedback });
        const parsed = translationDraftSchema.safeParse(draft);
        if (!parsed.success) {
          const detail = formatSchemaError(parsed.error);
          lastProblem = detail;
          return { feedback: detail, attemptsLeft: state.attemptsLeft - 1 };
        }
        const check = checkTranslation(profile, parsed.data.fields);
        if (check.outcome === "valid") {
          accepted = parsed.data.fields;
          return { feedback: null, attemptsLeft: state.attemptsLeft - 1 };
        }
        return { feedback: check.reasons.join(" "), attemptsLeft: state.attemptsLeft - 1 };
      } catch (error) {
        lastProblem = error;
        return { feedback: "La llamada al modelo falló.", attemptsLeft: state.attemptsLeft - 1 };
      }
    })
    .addEdge(START, "translate")
    .addConditionalEdges("translate", (state) => {
      if (state.feedback === null || state.attemptsLeft <= 0) {
        return END;
      }
      return "translate";
    })
    .compile();

  await graph.invoke({ feedback: null, attemptsLeft: TRANSLATE_CV_MAX_ATTEMPTS });

  if (accepted === null) {
    throw new ApplicationError("translation_failed", TRANSLATION_FAILED, lastProblem);
  }
  return accepted;
}
