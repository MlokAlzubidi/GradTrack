import { z } from "zod";

// Create Team Validation
export const createTeamSchema = z.object({
    name: z.string()
        .trim()
        .min(3, "Team name must be at least 3 characters")
        .max(60, "Team name cannot exceed 60 characters")
}).strict();

// Invite Member Validation
export const inviteMemberSchema = z.object({
    universityId: z.string()
        .trim()
        .regex(/^\d{11}$/, "University ID must contain exactly 11 digits")
}).strict();
