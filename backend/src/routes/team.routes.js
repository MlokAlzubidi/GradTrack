import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { createTeamSchema, inviteMemberSchema, assignSupervisorSchema } from "../validators/team.validator.js";
import { createTeam, getMyTeam, getTeam, assignSupervisor, inviteMember, removeMember, leaveTeam } from "../controllers/team.controller.js";

const router = express.Router();
router.post("/", protect, authorizeRoles("student"), validate(createTeamSchema), createTeam);
router.get("/me", protect, authorizeRoles("student"), getMyTeam);
router.get("/:id", protect, getTeam);
router.patch("/:id/supervisor", protect, authorizeRoles("supervisor"), validate(assignSupervisorSchema), assignSupervisor);
router.post("/:id/invitations", protect, authorizeRoles("student"), validate(inviteMemberSchema), inviteMember);
router.delete("/:id/members/:userId", protect, authorizeRoles("student"), removeMember);
router.post("/:id/leave", protect, authorizeRoles("student"), leaveTeam);
export default router;
