import { z } from "zod";

export const engagementSchema = z.enum([
  "full_time",
  "part_time",
  "contract",
  "freelance",
  "internship",
  "volunteer",
]);

export type Engagement = z.infer<typeof engagementSchema>;
