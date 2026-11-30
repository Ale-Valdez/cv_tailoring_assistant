import type { CvTranslator } from "@cv-tailor/application";
import { translationSourceFields } from "@cv-tailor/domain";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

import { createChatModel } from "../model-factory.ts";
import type { ModelConfig } from "../model-config.ts";
import { runTranslateCvGraph } from "./graph.ts";
import { buildTranslateCvPrompt } from "./prompt.ts";
import { modelTranslationSchema } from "./schema.ts";

export function createCvTranslator(config: ModelConfig): CvTranslator {
  const structured = createChatModel(config).withStructuredOutput(modelTranslationSchema);
  return {
    async translate(input) {
      const fields = await runTranslateCvGraph(input.profile, {
        async structure({ feedback }) {
          const prompt = buildTranslateCvPrompt({
            language: input.language,
            fields: translationSourceFields(input.profile),
            feedback,
          });
          return structured.invoke([new SystemMessage(prompt.system), new HumanMessage(prompt.user)]);
        },
      });
      return { fields };
    },
  };
}
