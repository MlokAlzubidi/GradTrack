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

const objectId = (label) => z.string()
    .regex(/^[0-9a-fA-F]{24}$/, `Invalid ${label} ID`);

// Supervisor: Add Member Validation
export const supervisorAddMemberSchema = inviteMemberSchema;

// Supervisor: Change Leader Validation
export const changeLeaderSchema = z.object({
    userId: objectId("user")
}).strict();

// Supervisor: Move Member Validation
export const moveMemberSchema = z.object({
    userId: objectId("user"),
    targetTeamId: objectId("team")
}).strict();
