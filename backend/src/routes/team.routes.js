
import express from "express";

import {
    createTeam,
    getMyTeam,
    getTeam,
    inviteMember,
    removeMember,
    leaveTeam
} from "../controllers/team.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

import {
    createTeamSchema,
    inviteMemberSchema
} from "../validators/team.validator.js";

const router = express.Router();

// Create a team (the creator becomes its leader)
router.post("/", protect, authorizeRoles("student"), validate(createTeamSchema), createTeam);

// Get the current student's team (must stay before "/:id")
router.get("/me", protect, authorizeRoles("student"), getMyTeam);

// Get a team's information (team members and the team's supervisor)
router.get("/:id", protect, getTeam);

// Invite a student to the team (leader only)
router.post("/:id/invitations", protect, authorizeRoles("student"), validate(inviteMemberSchema), inviteMember);

// Remove a member from the team (leader only)
router.delete("/:id/members/:userId", protect, authorizeRoles("student"), removeMember);

// Leave the team
router.post("/:id/leave", protect, authorizeRoles("student"), leaveTeam);

export default router;
