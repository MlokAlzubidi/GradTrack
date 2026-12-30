
import express from "express";

import {
    getMyInvitations,
    acceptInvitation,
    declineInvitation
} from "../controllers/invitation.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";

const router = express.Router();

// Get the current student's pending invitations
router.get("/me", protect, authorizeRoles("student"), getMyInvitations);

// Accept an invitation
router.patch("/:id/accept", protect, authorizeRoles("student"), acceptInvitation);

// Decline an invitation
router.patch("/:id/decline", protect, authorizeRoles("student"), declineInvitation);

export default router;
