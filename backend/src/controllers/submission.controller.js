import {
    createSubmission,
    getStudentSubmissions,
    getPendingSubmissions,
    reviewSubmission,
    getSubmissionFile
} from "../services/submission.service.js";
import { getStudentSubmissionsSchema } from "../validators/submission.validator.js";

export const createSubmissionController = async (req, res, next) => {
    try {
        const submission = await createSubmission(
            req.body.taskId,
            req.user.userId,
            req.file
        );
        return res.status(201).json({
            success: true,
            message: "Submission created successfully",
            submission
        });
    } catch (error) {
        next(error);
    }
};

export const getStudentSubmissionsController = async (req, res, next) => {
    try {
        const result = getStudentSubmissionsSchema.safeParse(req.query);
        if (!result.success) return next(result.error);

        const submissions = await getStudentSubmissions(
            req.user.userId,
            result.data.taskId
        );
        return res.status(200).json({ success: true, data: submissions });
    } catch (error) {
        next(error);
    }
};

export const getPendingSubmissionsController = async (req, res, next) => {
    try {
        const submissions = await getPendingSubmissions(req.user.userId);
        return res.status(200).json({ success: true, data: submissions });
    } catch (error) {
        next(error);
    }
};

export const reviewSubmissionController = async (req, res, next) => {
    try {
        const submission = await reviewSubmission(
            req.params.submissionId,
            req.user.userId,
            req.body,
            req.user.role
        );
        return res.status(200).json({
            success: true,
            message: "Submission reviewed successfully",
            submission
        });
    } catch (error) {
        next(error);
    }
};

export const downloadSubmissionFileController = async (req, res, next) => {
    try {
        const file = await getSubmissionFile(
            req.params.submissionId,
            req.user.userId,
            req.user.role
        );

        return res.download(file.filePath, file.originalName, (error) => {
            if (error && !res.headersSent) next(error);
        });
    } catch (error) {
        next(error);
    }
};
