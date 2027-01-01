import { z } from "zod";

export const createProjectSchema = z.object({
    title: z.string().trim().min(3).max(150),
    domain: z.string().trim().max(100).optional().default(""),
    description: z.string().trim().max(3000).optional().default("")
}).strict();

export const updateProjectSchema = z.object({
    title: z.string().trim().min(3).max(150).optional(),
    domain: z.string().trim().max(100).optional(),
    description: z.string().trim().max(3000).optional()
}).strict().refine((data) => Object.keys(data).length > 0, "At least one field must be provided.");

export const supervisorRequestSchema = z.object({
    supervisorId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid supervisor ID.")
}).strict();

export const supervisorDecisionSchema = z.object({
    decision: z.enum(["accepted", "rejected"])
}).strict();
