import { z } from "zod";

import { applicationStatusSchema } from "@cv-tailor/domain";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
});

export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

export const privacyResponseSchema = z.object({
  langsmithTracing: z.boolean(),
  maxPdfBytes: z.number().int().positive(),
  maxJobTextChars: z.number().int().positive(),
});

export type PrivacyResponse = z.infer<typeof privacyResponseSchema>;

export const analyzeJobRequestSchema = z.object({
  text: z.string(),
});

export type AnalyzeJobRequest = z.infer<typeof analyzeJobRequestSchema>;

export const reviewSuggestionRequestSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("accept") }),
  z.object({ decision: z.literal("reject") }),
  z.object({ decision: z.literal("edit"), text: z.string() }),
]);

export type ReviewSuggestionRequest = z.infer<typeof reviewSuggestionRequestSchema>;

export const exportCvRequestSchema = z.object({
  language: z.enum(["es", "en"]).optional(),
});

export type ExportCvRequest = z.infer<typeof exportCvRequestSchema>;

export const reviewTranslationRequestSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("accept"), language: z.enum(["es", "en"]) }),
  z.object({
    decision: z.literal("edit"),
    language: z.enum(["es", "en"]),
    key: z.string(),
    text: z.string(),
  }),
]);

export type ReviewTranslationRequest = z.infer<typeof reviewTranslationRequestSchema>;

// PATCH /jobs/:id/application (ADR-033). Un campo ausente no cambia; `null` o vacío lo borra.
// `appliedAt` es una fecha ISO o `AAAA-MM-DD`. `sentWith` es la versión de PDF que se envió.
export const updateApplicationRequestSchema = z.strictObject({
  status: applicationStatusSchema.optional(),
  sourceUrl: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  appliedAt: z.string().nullable().optional(),
  sentWith: z.strictObject({ exportId: z.string() }).nullable().optional(),
});

export type UpdateApplicationRequest = z.infer<typeof updateApplicationRequestSchema>;

export { profileSchema, type ConfirmedProfile, type Profile, type ProfileStatus } from "@cv-tailor/domain";

export type {
  Application,
  ApplicationCoverage,
  ApplicationCvStatus,
  ApplicationExport,
  ApplicationStatus,
  ApplicationSummary,
  SentWith,
  StatusChange,
  Bullet,
  CitedBullet,
  Contact,
  ContactLink,
  CvLanguage,
  CvTranslation,
  CvTranslationField,
  CvTranslationStatus,
  LanguageLevel,
  LanguageSkill,
  DateSpan,
  Education,
  Engagement,
  Experience,
  JobMatchReport,
  JobPosting,
  Keyword,
  KeywordCoverage,
  MatchResult,
  MatchStatus,
  Project,
  Suggestion,
  SuggestionStatus,
  TailoredCv,
  Requirement,
  SkillEntry,
  SkillSource,
} from "@cv-tailor/domain";

export {
  applicationCoverageSchema,
  applicationCvStatusSchema,
  applicationExportSchema,
  applicationSchema,
  applicationStatusSchema,
  applicationSummarySchema,
  jobMatchReportSchema,
  jobPostingSchema,
  tailoredCvSchema,
} from "@cv-tailor/domain";
export {
  profileForRender,
  profileInLanguage,
  translationRequired,
  translationSourceFields,
  translationSourceHash,
} from "@cv-tailor/domain";
