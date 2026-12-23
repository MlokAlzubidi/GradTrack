import mongoose from "mongoose";
import { unlink } from "node:fs/promises";

import Submission from "../models/submission.model.js";
import Task from "../models/task.model.js";

const createServiceError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

export const createSubmissionService = ({
    SubmissionModel,
    TaskModel
}) => {

    const createSubmission = async (taskId, userId, file) => {

        // 1. Check if the file exists
        if (!file) {
            throw createServiceError("File is required", 400);
        }

        const session = await mongoose.startSession();

        try {

            let submission;

            // 2. Start MongoDB transaction
            await session.withTransaction(async () => {

                // 3. Check if the task exists
                const task = await TaskModel
                    .findById(taskId)
                    .session(session);

                if (!task) {
                    throw createServiceError("Task not found", 404);
                }

                // 4. Check if the user is assigned to this task
                if (task.assignedTo.toString() !== String(userId)) {
                    throw createServiceError(
                        "You are not assigned to this task",
                        403
                    );
                }

                // 5. Find the latest submission
                const lastSubmission = await SubmissionModel
                    .findOne({ task: taskId })
                    .sort({ version: -1 })
                    .session(session);

                // 6. Check if a new submission is allowed
                if (
                    lastSubmission &&
                    lastSubmission.status === "pending_review"
                ) {
                    throw createServiceError(
                        "Your submission is still pending review",
                        400
                    );
                }

                // 7. Calculate the new version
                const version = lastSubmission
                    ? lastSubmission.version + 1
                    : 1;

                // 8. Calculate submission date and lateness
                const submittedAt = new Date();

                const isLate = task.dueDate
                    ? submittedAt > task.dueDate
                    : false;

                // 9. Create a new submission
                submission = new SubmissionModel({
                    task: taskId,
                    submittedBy: userId,
                    version,
                    file: {
                        originalName: file.originalname,
                        storedName: file.filename,
                        path: file.path,
                        mimeType: file.mimetype,
                        size: file.size
                    },
                    status: "pending_review",
                    submittedAt,
                    isLate
                });

                await submission.save({ session });

                // 10. Update task status
                task.status = "completed";
                await task.save({ session });
            });

            return submission;

        } catch (error) {

            // 11. Delete uploaded file if the operation fails
            if (file.path) {
                try {
                    await unlink(file.path);
                } catch (cleanupError) {
                    if (cleanupError.code !== "ENOENT") {
                        error.cleanupError = cleanupError;
                    }
                }
            }

            throw error;

        } finally {

            // 12. Close the database session
            await session.endSession();
        }
    };

    return {
        createSubmission
    };
};

// Create service instance
const submissionService = createSubmissionService({
    SubmissionModel: Submission,
    TaskModel: Task
});

// Export service functions
export const createSubmission = submissionService.createSubmission;