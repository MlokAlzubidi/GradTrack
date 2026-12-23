import { createSubmission } from "../services/submission.service.js";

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