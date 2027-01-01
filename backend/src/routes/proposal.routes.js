
import express from "express";

import {
    uploadProposal,
    getProposalVersions,
    reviewProposal,
    downloadProposalFile
} from "../controllers/proposal.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import upload, { validateProposalFile } from "../middleware/proposal.upload.js";
import { validate } from "../middleware/validate.middleware.js";
import { proposalUploadSchema, proposalReviewSchema } from "../validators/proposal.validator.js";

const router = express.Router();

router.use(protect);

// Upload a new proposal version (team leader only)
router.post(
    "/me/proposals",
    authorizeRoles("student"),
    upload.single("proposal"),
    validateProposalFile,
    validate(proposalUploadSchema, { cleanupUploads: true }),
    uploadProposal
);

// View proposal versions
router.get(
    "/:projectId/proposals",
    authorizeRoles("student", "supervisor"),
    getProposalVersions
);

router.get(
    "/:projectId/proposals/:proposalId/file",
    authorizeRoles("student", "supervisor"),
    downloadProposalFile
);

// Review proposal (assigned supervisor only)
router.patch(
    "/proposals/:proposalId/review",
    authorizeRoles("supervisor"),
    validate(proposalReviewSchema),
    reviewProposal
);

export default router;
