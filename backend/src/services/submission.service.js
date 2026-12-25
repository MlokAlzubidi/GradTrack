import mongoose from "mongoose";
import { unlink } from "node:fs/promises";

import Submission from "../models/submission.model.js";
import Task from "../models/task.model.js";
import Team from "../models/team.model.js";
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
    notificationService = null
}) => {
    const createSubmission = async (taskId, userId, file) => {
        if (!file) throw createServiceError("File is required", 400);

        const session = await mongoose.startSession();
        try {
            let submission;
            let supervisorId = null;

            await session.withTransaction(async () => {
                const task = await TaskModel.findById(taskId).session(session);
                if (!task) throw createServiceError("Task not found", 404);

                if (task.assignedTo.toString() !== String(userId)) {
                    throw createServiceError("You are not assigned to this task", 403);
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
                const version = lastSubmission ? lastSubmission.version + 1 : 1;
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
                    isLate: task.dueDate ? submittedAt > task.dueDate : false
                });

                await submission.save({ session });
                task.status = "completed";
                await task.save({ session });

                const team = await TeamModel.findById(task.team).session(session);
                supervisorId = team?.supervisor || null;
            });

            await notifySafely({
                recipient: supervisorId,
                sender: null,
                source: "system",
                type: "submission_uploaded",
                title: "New submission",
                message: "A student submitted a file for review.",
                relatedEntity: { model: "Submission", id: submission._id }
            }, supervisorId ? notificationService : null);

            return submission;
        } catch (error) {
            if (file.path) {
                try {
                    await unlink(file.path);
                } catch (cleanupError) {
                    if (cleanupError.code !== "ENOENT") error.cleanupError = cleanupError;
                }
            }
            throw error;
        } finally {
            await session.endSession();
        }
    };

    const getStudentSubmissions = async (userId, taskId = null) => {
        const filter = { submittedBy: userId };
        if (taskId) filter.task = taskId;

        return SubmissionModel.find(filter)
            .sort({ task: 1, version: 1 })
            .populate({
                path: "task",
                select: "title description team dueDate status assignedTo"
            });
    };

    const getPendingSubmissions = async (supervisorId) => {
        const teams = await TeamModel.find({
            supervisor: supervisorId,
            status: "active"
        }).select("_id");
        const tasks = await TaskModel.find({
            team: { $in: teams.map((team) => team._id) }
        }).select("_id");

        return SubmissionModel.find({
            task: { $in: tasks.map((task) => task._id) },
            status: "pending_review"
        })
            .sort({ submittedAt: 1 })
            .select("-file.path")
            .populate({
                path: "task",
                select: "title description team dueDate status assignedTo"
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
            throw createServiceError("Only supervisors can review submissions", 403);
        }

        if (!["approved", "revision_requested"].includes(reviewData.status)) {
            throw createServiceError("Invalid submission review status", 400);
        }

        const submission = await SubmissionModel.findById(submissionId);
        if (!submission) throw createServiceError("Submission not found", 404);

        if (submission.status !== "pending_review") {
            throw createServiceError("Only pending submissions can be reviewed", 400);
        }

        const task = await TaskModel.findById(submission.task);
        if (!task) throw createServiceError("Task not found", 404);
        const team = await TeamModel.findById(task.team);
        if (!team) throw createServiceError("Team not found", 404);

        if (!team.supervisor || team.supervisor.toString() !== String(supervisorId)) {
            throw createServiceError(
                "You are not authorized to review submissions for this team",
                403
            );
        }

        submission.status = reviewData.status;
        submission.feedback = reviewData.feedback ?? "";
        submission.reviewedBy = supervisorId;
        submission.reviewedAt = new Date();
        await submission.save();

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
            relatedEntity: { model: "Submission", id: submission._id }
        }, notificationService);

        return submission;
    };

    return {
        createSubmission,
        getStudentSubmissions,
        getPendingSubmissions,
        reviewSubmission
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
