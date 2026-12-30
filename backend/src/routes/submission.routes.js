import express from "express";

import {
    createSubmissionController,
    getStudentSubmissionsController,
    getPendingSubmissionsController,
    reviewSubmissionController,
    downloadSubmissionFileController
} from "../controllers/submission.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import upload, { validateUploadedFile } from "../config/multer.config.js";
import {
    createSubmissionSchema,
    reviewSubmissionSchema
} from "../validators/submission.validator.js";

const router = express.Router();

router.get(
    "/",
    protect,
    authorizeRoles("student"),
    getStudentSubmissionsController
);

router.get(
    "/pending",
    protect,
    authorizeRoles("supervisor"),
    getPendingSubmissionsController
);

router.get(
    "/:submissionId/file",
    protect,
    downloadSubmissionFileController
);

router.post(
    "/",
    protect,
    authorizeRoles("student"),
    upload.single("file"),
    validateUploadedFile,
    validate(createSubmissionSchema, { cleanupUploads: true }),
    createSubmissionController
);

router.patch(
    "/:submissionId/review",
    protect,
    authorizeRoles("supervisor"),
    validate(reviewSubmissionSchema),
    reviewSubmissionController
);

export default router;
