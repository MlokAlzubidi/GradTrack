
import mongoose from "mongoose";
import { unlink } from "node:fs/promises";
import { access } from "node:fs/promises";

import Submission from "../models/submission.model.js";
import Task from "../models/task.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";
import { resolveSubmissionFilePath } from "../utils/submission-file-path.js";
import { createNotification } from "./notification.service.js";

const createServiceError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const notifySafely = async (notificationData, notificationService) => {
    if (!notificationService) return;

    try {
        await notificationService(notificationData);
    } catch (error) {
        console.error("Submission notification failed:", error.message);
    }
};

export const createSubmissionService = ({
    SubmissionModel,
    TaskModel,
    TeamModel,
    UserModel = User,
    notificationService = null
}) => {

    const createSubmission = async (taskId, userId, file) => {
        if (!file) {
            throw createServiceError("File is required", 400);
        }

        const session = await mongoose.startSession();

        try {
            let submission;
            let supervisorId = null;
            let requiresSupervisorReview = false;

            await session.withTransaction(async () => {
                const task = await TaskModel.findById(taskId).session(session);

                if (!task) {
                    throw createServiceError("Task not found", 404);
                }

                if (String(task.assignedTo) !== String(userId)) {
                    throw createServiceError(
                        "You are not assigned to this task",
                        403
                    );
                }

                const activeMembership = await TeamModel.exists({
                    _id: task.team,
                    status: "active",
                    members: userId
                }).session(session);

                if (!activeMembership) {
                    throw createServiceError(
                        "You are no longer a member of this task's active team",
                        403
                    );
                }

                const lastSubmission = await SubmissionModel
                    .findOne({ task: taskId })
                    .sort({ version: -1 })
                    .session(session);

                if (lastSubmission?.status === "pending_review") {
                    throw createServiceError(
                        "Your submission is still pending review",
                        400
                    );
                }

                const submittedAt = new Date();
                const version = lastSubmission
                    ? lastSubmission.version + 1
                    : 1;

                requiresSupervisorReview =
                    task.requiresSupervisorReview === true;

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
                    status: requiresSupervisorReview
                        ? "pending_review"
                        : "approved",
                    submittedAt,
                    isLate: task.dueDate
                        ? submittedAt > task.dueDate
                        : false
                });

                await submission.save({ session });

                // Completing the task after successful file upload.
                task.status = "completed";
                await task.save({ session });

                if (requiresSupervisorReview) {
                    const team = await TeamModel
                        .findById(task.team)
                        .session(session);

                    supervisorId = team?.supervisor || null;
                }
            });

            // Notify the supervisor only when review is required.
            if (requiresSupervisorReview && supervisorId) {
                await notifySafely({
                    recipient: supervisorId,
                    sender: null,
                    source: "system",
                    type: "submission_uploaded",
                    title: "New submission",
                    message: "A student submitted a file for review.",
                    relatedEntity: {
                        model: "Submission",
                        id: submission._id
                    }
                }, notificationService);
            }

            return submission;

        } catch (error) {
            if (file.filename) {
                try {
                    await unlink(
                        resolveSubmissionFilePath({
                            storedName: file.filename
                        })
                    );
                } catch (cleanupError) {
                    if (cleanupError.code !== "ENOENT") {
                        error.cleanupError = cleanupError;
                    }
                }
            }

            throw error;

        } finally {
            await session.endSession();
        }
    };

    const getStudentSubmissions = async (userId, taskId = null) => {
        const filter = { submittedBy: userId };

        if (taskId) {
            filter.task = taskId;
        }

        return SubmissionModel.find(filter)
            .sort({ task: 1, version: 1 })
            .populate({
                path: "task",
                select: "title description team dueDate status assignedTo requiresSupervisorReview"
            });
    };

    const getPendingSubmissions = async (supervisorId) => {
        const teams = await TeamModel.find({
            supervisor: supervisorId,
            status: "active"
        }).select("_id");

        const tasks = await TaskModel.find({
            team: { $in: teams.map((team) => team._id) },
            requiresSupervisorReview: true
        }).select("_id");

        return SubmissionModel.find({
            task: { $in: tasks.map((task) => task._id) },
            status: "pending_review"
        })
            .sort({ submittedAt: 1 })
            .select("-file.path")
            .populate({
                path: "task",
                select: "title description team dueDate status assignedTo requiresSupervisorReview"
            })
            .populate({
                path: "submittedBy",
                select: "fullName universityId email"
            });
    };

    const reviewSubmission = async (
        submissionId,
        supervisorId,
        reviewData,
        reviewerRole = "supervisor"
    ) => {
        if (reviewerRole !== "supervisor") {
            throw createServiceError(
                "Only supervisors can review submissions",
                403
            );
        }

        const reviewer = await UserModel
            .findById(supervisorId)
            .select("role isActive");

        if (
            !reviewer ||
            !reviewer.isActive ||
            reviewer.role !== "supervisor"
        ) {
            throw createServiceError(
                "Only supervisors can review submissions",
                403
            );
        }

        if (!["approved", "revision_requested"].includes(reviewData.status)) {
            throw createServiceError(
                "Invalid submission review status",
                400
            );
        }

        const session = await mongoose.startSession();
        let submission;

        try {
            await session.withTransaction(async () => {
                submission = await SubmissionModel
                    .findById(submissionId)
                    .session(session);

                if (!submission) {
                    throw createServiceError("Submission not found", 404);
                }

                if (submission.status !== "pending_review") {
                    throw createServiceError(
                        "Only pending submissions can be reviewed",
                        400
                    );
                }

                const task = await TaskModel
                    .findById(submission.task)
                    .session(session);

                if (!task) {
                    throw createServiceError("Task not found", 404);
                }

                if (task.requiresSupervisorReview !== true) {
                    throw createServiceError(
                        "This task does not require supervisor review",
                        403
                    );
                }

                const team = await TeamModel
                    .findById(task.team)
                    .session(session);

                if (!team) {
                    throw createServiceError("Team not found", 404);
                }

                if (
                    !team.supervisor ||
                    String(team.supervisor) !== String(supervisorId)
                ) {
                    throw createServiceError(
                        "You are not authorized to review submissions for this team",
                        403
                    );
                }

                submission.status = reviewData.status;
                submission.feedback = reviewData.feedback ?? "";
                submission.reviewedBy = supervisorId;
                submission.reviewedAt = new Date();

                await submission.save({ session });

                task.status = reviewData.status === "revision_requested"
                    ? "in_progress"
                    : "completed";

                await task.save({ session });
            });

        } finally {
            await session.endSession();
        }

        await notifySafely({
            recipient: submission.submittedBy,
            sender: null,
            source: "system",
            type: reviewData.status === "approved"
                ? "submission_reviewed"
                : "submission_revision_requested",
            title: reviewData.status === "approved"
                ? "Submission approved"
                : "Revision requested",
            message: reviewData.feedback ||
                (reviewData.status === "approved"
                    ? "Your submission was approved."
                    : "Please submit a new revision."),
            relatedEntity: {
                model: "Submission",
                id: submission._id
            }
        }, notificationService);

        return submission;
    };

    const getSubmissionFile = async (submissionId, userId, userRole) => {
        const submission = await SubmissionModel
            .findById(submissionId)
            .select("task submittedBy file");

        if (!submission) {
            throw createServiceError("Submission not found", 404);
        }

        const task = await TaskModel
            .findById(submission.task)
            .select("team");

        if (!task) {
            throw createServiceError("Task not found", 404);
        }

        const team = await TeamModel
            .findById(task.team)
            .select("supervisor");

        const isOwner =
            userRole === "student" &&
            String(submission.submittedBy) === String(userId);

        const isSupervisor =
            userRole === "supervisor" &&
            String(team?.supervisor) === String(userId);

        if (!isOwner && !isSupervisor) {
            throw createServiceError(
                "You are not authorized to download this submission",
                403
            );
        }

        if (!submission.file?.storedName) {
            throw createServiceError("Submission file not found", 404);
        }

        const filePath = resolveSubmissionFilePath(submission.file);

        try {
            await access(filePath);
        } catch {
            throw createServiceError("Submission file not found", 404);
        }

        return {
            filePath,
            originalName:
                submission.file.originalName || submission.file.storedName
        };
    };

    return {
        createSubmission,
        getStudentSubmissions,
        getPendingSubmissions,
        reviewSubmission,
        getSubmissionFile
    };
};

const submissionService = createSubmissionService({
    SubmissionModel: Submission,
    TaskModel: Task,
    TeamModel: Team,
    notificationService: createNotification
});

export const createSubmission = submissionService.createSubmission;
export const getStudentSubmissions = submissionService.getStudentSubmissions;
export const getPendingSubmissions = submissionService.getPendingSubmissions;
export const reviewSubmission = submissionService.reviewSubmission;
export const getSubmissionFile = submissionService.getSubmissionFile;
