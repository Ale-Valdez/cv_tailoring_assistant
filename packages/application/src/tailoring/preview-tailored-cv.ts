import { DomainError, profileForRender, profileInLanguage, type CvLanguage } from "@cv-tailor/domain";

import { ApplicationError } from "../errors.ts";
import type { CvHtmlRenderer } from "../ports/cv-html-renderer.ts";
import { loadTailoringProposal, type GenerateTailoringProposalDeps } from "./generate-tailoring-proposal.ts";

const PROPOSAL_NOT_FOUND = "Todavía no hay una propuesta para esta oferta.";

export interface PreviewTailoredCvDeps extends Pick<GenerateTailoringProposalDeps, "profiles" | "tailoredCvs"> {
  htmlRenderer: CvHtmlRenderer;
}

export async function previewTailoredCv(
  deps: PreviewTailoredCvDeps,
  jobPostingId: string,
  language?: CvLanguage,
): Promise<string> {
  const cv = await loadTailoringProposal(deps, jobPostingId);
  if (cv === null) {
    throw new ApplicationError("proposal_not_found", PROPOSAL_NOT_FOUND);
  }
  try {
    const rendered = profileForRender(cv);
    const printable = language === undefined ? rendered : profileInLanguage(rendered, language, cv.translations);
    return deps.htmlRenderer.render(printable);
  } catch (error) {
    if (error instanceof DomainError) {
      const code = error.code === "invalid_input" ? "export_not_ready" : "invalid_tailored_cv";
      throw new ApplicationError(code, error.message, error);
    }
    throw error;
  }
}
