
import express from "express";

import {
    createTeam,
    getMyTeam,
    getTeam,
    inviteMember,
    getTeamInvitations,
    removeMember,
    leaveTeam
} from "../controllers/team.controller.js";

import {
    getSupervisedTeams,
    addMember,
    removeMember as supervisorRemoveMember,
    changeLeader,
    moveMember,
    dissolveTeam
} from "../controllers/supervisorTeam.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

import {
    createTeamSchema,
    inviteMemberSchema,
    supervisorAddMemberSchema,
    changeLeaderSchema,
    moveMemberSchema
} from "../validators/team.validator.js";

const router = express.Router();

// Create a team (the creator becomes its leader)
router.post("/", protect, authorizeRoles("student"), validate(createTeamSchema), createTeam);

// Get the current student's team (must stay before "/:id")
router.get("/me", protect, authorizeRoles("student"), getMyTeam);

// Get the teams the current supervisor is responsible for (must stay before "/:id")
router.get("/supervised", protect, authorizeRoles("supervisor"), getSupervisedTeams);

// Get a team's information (team members and the team's supervisor)
router.get("/:id", protect, getTeam);

// List the team's pending invitations (leader only)
router.get("/:id/invitations", protect, authorizeRoles("student"), getTeamInvitations);

// Invite a student to the team (leader only)
router.post("/:id/invitations", protect, authorizeRoles("student"), validate(inviteMemberSchema), inviteMember);

// Remove a member from the team (leader only)
router.delete("/:id/members/:userId", protect, authorizeRoles("student"), removeMember);

// Leave the team
router.post("/:id/leave", protect, authorizeRoles("student"), leaveTeam);

// Supervisor team management (the team's own supervisor only)

// Add a student to the team
router.post("/:id/supervisor/members", protect, authorizeRoles("supervisor"), validate(supervisorAddMemberSchema), addMember);

// Remove a member from the team
router.delete("/:id/supervisor/members/:userId", protect, authorizeRoles("supervisor"), supervisorRemoveMember);

// Make another member the team leader
router.patch("/:id/supervisor/leader", protect, authorizeRoles("supervisor"), validate(changeLeaderSchema), changeLeader);

// Move a member to another team of the same supervisor
router.post("/:id/supervisor/move", protect, authorizeRoles("supervisor"), validate(moveMemberSchema), moveMember);

// Dissolve the team
router.post("/:id/supervisor/dissolve", protect, authorizeRoles("supervisor"), dissolveTeam);

export default router;
