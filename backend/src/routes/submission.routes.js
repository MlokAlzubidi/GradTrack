import express from "express";

import { createSubmissionController } from "../controllers/submission.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

import upload from "../config/multer.config.js";

import { createSubmissionSchema } from "../validators/submission.validator.js";
import {
    validateUploadedFile
} from "../config/multer.config.js";

const router = express.Router();

router.post(
    "/",
    protect,
    upload.single("file"),
    validateUploadedFile,
    validate(createSubmissionSchema),
    createSubmissionController
);

export default router;