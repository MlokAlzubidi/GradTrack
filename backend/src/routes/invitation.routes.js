import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import { getMyInvitations, acceptInvitation, declineInvitation } from "../controllers/invitation.controller.js";

const router = express.Router();
router.get("/me", protect, authorizeRoles("student"), getMyInvitations);
router.patch("/:id/accept", protect, authorizeRoles("student"), acceptInvitation);
router.patch("/:id/decline", protect, authorizeRoles("student"), declineInvitation);
export default router;
