import { z } from "zod";

// Create Task Validation
export const createTaskSchema = z.object({
    title: z.string()
        .trim()
        .min(3, "Task title must be at least 3 characters")
        .max(100, "Task title cannot exceed 100 characters"),

    description: z.string()
        .trim()
        .optional(),

    team: z.string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid team ID"),

    assignedTo: z.string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid user ID"),

    dueDate: z.string()
        .datetime("Invalid due date")
        .refine((date) => new Date(date) > new Date(), {
            message: "Due date must be in the future"
        })
        .optional()
        .nullable(),

    requiresSupervisorReview: z.boolean().optional().default(false)
}).strict();

// Update Task Validation
export const updateTaskSchema = z.object({
    title: z.string()
        .trim()
        .min(3, "Task title must be at least 3 characters")
        .max(100, "Task title cannot exceed 100 characters")
        .optional(),

    description: z.string()
        .trim()
        .optional(),

    // Give the task to another member of the same team (team leader only)
    assignedTo: z.string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid user ID")
        .optional(),

    dueDate: z.string()
        .datetime("Invalid due date")
        .refine((date) => new Date(date) > new Date(), {
            message: "Due date must be in the future"
        })
        .nullable()
        .optional(),

    requiresSupervisorReview: z.boolean().optional()
}).strict();

// Update Task Status Validation
export const updateTaskStatusSchema = z.object({
    status: z.enum(
        ["open", "in_progress", "completed"],
        "Invalid task status"
    )
}).strict();