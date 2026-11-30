import { createCvTranslator, createJobAnalyzer, createProfileExtractor, createTailoringProposer } from "@cv-tailor/adapter-ai";
import { createCvHtmlRenderer } from "@cv-tailor/adapter-cv-template";
import { createPdfGenerator } from "@cv-tailor/adapter-pdf-renderer";
import { createUnpdfTextReader } from "@cv-tailor/adapter-pdf-reader";
import {
  createFileStorage,
  createPrismaApplicationRepository,
  createPrismaJobPostingRepository,
  createPrismaProfileRepository,
  createPrismaTailoredCvRepository,
} from "@cv-tailor/adapter-persistence";
import {
  analyzeJobPosting,
  deleteApplication,
  exportTailoredCv,
  generateTailoringProposal,
  importProfileFromPdf,
  listApplications,
  loadApplication,
  loadConfirmedProfile,
  loadJobPosting,
  loadLatestJobPosting,
  loadTailoredCvExport,
  loadTailoringProposal,
  matchJobPosting,
  previewTailoredCv,
  reviewSuggestion,
  reviewTranslation,
  storeConfirmedProfile,
  translateTailoredCv,
  updateApplication,
  type ReviewDecision,
  type UpdateApplicationInput,
  type TranslationReview,
} from "@cv-tailor/application";

import type { RuntimeConfig } from "./config.ts";
import {
  createFixtureJobAnalyzer,
  createFixtureProfileExtractor,
  createFixtureTailoringProposer,
  createFixtureCvTranslator,
} from "./fixture-adapters.ts";

export function compose(input: RuntimeConfig) {
  const profiles = createPrismaProfileRepository();
  const jobs = createPrismaJobPostingRepository();
  const applications = createPrismaApplicationRepository();
  const importDeps = {
    pdfTextReader: createUnpdfTextReader(),
    profileExtractor: input.fixtures ? createFixtureProfileExtractor() : createProfileExtractor(input.model),
  };
  const analyzeDeps = {
    jobAnalyzer: input.fixtures ? createFixtureJobAnalyzer() : createJobAnalyzer(input.model),
    jobPostings: jobs,
    applications,
  };
  const tailoredCvs = createPrismaTailoredCvRepository();
  const exportDeps = {
    profiles,
    tailoredCvs,
    htmlRenderer: createCvHtmlRenderer(),
    pdfGenerator: createPdfGenerator({ baseUrl: input.rendererUrl }),
    files: createFileStorage(input.filesDir),
  };
  const applicationDeps = { applications, jobPostings: jobs, tailoredCvs };
  const proposalDeps = {
    profiles,
    jobPostings: jobs,
    tailoredCvs,
    proposer: input.fixtures ? createFixtureTailoringProposer() : createTailoringProposer(input.model),
  };
  return {
    langsmithTracing: input.langsmithTracing,
    importProfileFromPdf: (pdf: Uint8Array) => importProfileFromPdf(importDeps, pdf),
    storeConfirmedProfile: (value: unknown) => storeConfirmedProfile(profiles, value),
    loadConfirmedProfile: () => loadConfirmedProfile(profiles),
    analyzeJobPosting: (text: string) => analyzeJobPosting(analyzeDeps, text),
    loadLatestJobPosting: () => loadLatestJobPosting(jobs),
    loadJobPosting: (id: string) => loadJobPosting(jobs, id),
    listApplications: () => listApplications(applicationDeps),
    loadApplication: (jobPostingId: string) => loadApplication(applicationDeps, jobPostingId),
    updateApplication: (jobPostingId: string, input: UpdateApplicationInput) =>
      updateApplication(applicationDeps, jobPostingId, input),
    deleteApplication: (jobPostingId: string) =>
      deleteApplication({ ...applicationDeps, files: exportDeps.files }, jobPostingId),
    matchJobPosting: (id: string) => matchJobPosting({ profiles, jobPostings: jobs }, id),
    generateTailoringProposal: (id: string) => generateTailoringProposal(proposalDeps, id),
    loadTailoringProposal: (id: string) => loadTailoringProposal(proposalDeps, id),
    previewTailoredCv: (id: string, language?: "es" | "en") =>
      previewTailoredCv({ ...proposalDeps, htmlRenderer: createCvHtmlRenderer() }, id, language),
    exportTailoredCv: (id: string, language?: "es" | "en") => exportTailoredCv(exportDeps, id, language),
    loadTailoredCvExport: (id: string, exportId: string) => loadTailoredCvExport(exportDeps, id, exportId),
    reviewSuggestion: (tailoredCvId: string, suggestionId: string, decision: ReviewDecision) =>
      reviewSuggestion({ jobPostings: jobs, tailoredCvs }, tailoredCvId, suggestionId, decision),
    translateTailoredCv: (id: string, language: "es" | "en") =>
      translateTailoredCv(
        {
          ...proposalDeps,
          translator: input.fixtures ? createFixtureCvTranslator() : createCvTranslator(input.model),
        },
        id,
        language,
      ),
    reviewTranslation: (id: string, review: TranslationReview) =>
      reviewTranslation({ profiles, tailoredCvs }, id, review),
  };
}

export type AppServices = ReturnType<typeof compose>;
