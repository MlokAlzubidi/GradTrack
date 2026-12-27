import { z } from "zod";

export const createTeamSchema = z.object({
    name: z.string().trim().min(3).max(60)
}).strict();

export const inviteMemberSchema = z.object({
    universityId: z.string().trim().regex(/^\d{11}$/)
}).strict();

export const assignSupervisorSchema = z.object({
    supervisorId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid supervisor ID")
}).strict();
