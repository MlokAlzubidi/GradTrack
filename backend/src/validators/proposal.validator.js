import { z } from "zod";

export const proposalUploadSchema = z.object({
    notes: z.string().trim().max(2000).optional().default("")
}).strict();

export const proposalReviewSchema = z.object({
    decision: z.enum(["accepted", "revision_requested"]),
    comment: z.string().trim().max(3000).optional().default("")
}).strict();
