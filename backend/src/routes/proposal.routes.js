
import express from "express";

import {
    uploadProposal,
    getProposalVersions,
    reviewProposal
} from "../controllers/proposal.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import upload from "../middleware/proposal.upload.js";

const router = express.Router();

router.use(protect);

// Upload a new proposal version (team leader only)
router.post(
    "/me/proposals",
    authorizeRoles("student"),
    upload.single("proposal"),
    uploadProposal
);

// View proposal versions
router.get(
    "/:projectId/proposals",
    authorizeRoles("student", "supervisor"),
    getProposalVersions
);

// Review proposal (assigned supervisor only)
router.patch(
    "/proposals/:proposalId/review",
    authorizeRoles("supervisor"),
    reviewProposal
);

export default router;
