import { z } from "zod";

export const createSubmissionSchema = z.object({
    taskId: z.string().regex(
        /^[0-9a-fA-F]{24}$/,
        "Invalid task ID"
    )
}).strict();