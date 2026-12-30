import { z } from "zod";

export const createSubmissionSchema = z.object({
    taskId: z.string().regex(
        /^[0-9a-fA-F]{24}$/,
        "Invalid task ID"
    )
}).strict();

export const getStudentSubmissionsSchema = z.object({
    taskId: z.string().regex(
        /^[0-9a-fA-F]{24}$/,
        "Invalid task ID"
    ).optional()
}).strict();

export const reviewSubmissionSchema = z.object({
    status: z.enum(
        ["approved", "revision_requested"],
        "Review status must be approved or revision_requested"
    ),
    feedback: z.string()
        .trim()
        .max(2000, "Feedback cannot exceed 2000 characters")
        .optional()
}).strict();
