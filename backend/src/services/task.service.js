
import mongoose from "mongoose";
import { unlink } from "node:fs/promises";
import Task from "../models/task.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";
import Submission from "../models/submission.model.js";
import { resolveSubmissionFilePath } from "../utils/submission-file-path.js";
import { createNotification } from "./notification.service.js";

const createServiceError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const notifySafely = async (notificationService, data) => {
    if (!notificationService) return;
    try {
        await notificationService(data);
    } catch (error) {
        console.error("Task notification failed:", error.message);
    }
};

export const createTaskService = ({
    TaskModel,
    TeamModel,
    UserModel,
    SubmissionModel = Submission,
    notificationService = null
}) => {

    // Create a new task - Team Leader only
    const createTask = async (taskData, userId) => {
        const team = await TeamModel.findById(taskData.team);

        if (!team) {
            throw createServiceError("Team not found", 404);
        }

        if (!team.isLeader(userId)) {
            throw createServiceError("Only the team leader can create tasks", 403);
        }

        const user = await UserModel.findById(taskData.assignedTo);

        if (!user) {
            throw createServiceError("User not found", 404);
        }

        const isMember =
            team.isLeader(taskData.assignedTo) ||
            team.hasMember(taskData.assignedTo);

        if (!isMember) {
            throw createServiceError("Assigned user is not a member of this team", 400);
        }

        const task = new TaskModel({
            ...taskData,
            requiresSupervisorReview: taskData.requiresSupervisorReview === true
        });

        await task.save();

        if (notificationService && String(taskData.assignedTo) !== String(userId)) {
            await notifySafely(notificationService, {
                recipient: taskData.assignedTo,
                sender: null,
                source: "system",
                type: "task_assigned",
                title: "New task assigned to you",
                message: `You have a new task: "${task.title}".`,
                relatedEntity: { model: "Task", id: task._id }
            });
        }

        return task;
    };

    const getUserTasks = async (userId) => {
        return await TaskModel.find({
            assignedTo: userId
        }).sort({ createdAt: -1 });
    };

    const getTeamTasks = async (teamId, userId) => {
        const team = await TeamModel.findById(teamId);

        if (!team) {
            throw createServiceError("Team not found", 404);
        }

        if (!team.isLeader(userId)) {
            throw createServiceError("Only the team leader can view team tasks", 403);
        }

        return await TaskModel.find({
            team: teamId
        }).sort({ createdAt: -1 });
    };

    // Update task details - Team Leader only
    const updateTask = async (taskId, updateData, userId) => {
        const task = await TaskModel.findById(taskId);

        if (!task) {
            throw createServiceError("Task not found", 404);
        }

        const team = await TeamModel.findById(task.team);

        if (!team) {
            throw createServiceError("Team not found", 404);
        }

        if (!team.isLeader(userId)) {
            throw createServiceError("Only the team leader can update tasks", 403);
        }

        const previousAssignee = String(task.assignedTo);
        const reassigning =
            updateData.assignedTo !== undefined &&
            String(updateData.assignedTo) !== previousAssignee;

        if (reassigning) {
            if (!team.isLeader(updateData.assignedTo) && !team.hasMember(updateData.assignedTo)) {
                throw createServiceError("Assigned user is not a member of this team", 400);
            }

            // Submitted work stays with the student who submitted it
            if (task.status === "completed" || await SubmissionModel.exists({ task: task._id })) {
                throw createServiceError(
                    "This task already has a submission, so it can't be given to another member",
                    409
                );
            }
        }

        const updated = await TaskModel.findOneAndUpdate(
            // The task must still be with the same student when the change is saved
            reassigning ? { _id: taskId, assignedTo: task.assignedTo } : { _id: taskId },
            {
                $set: {
                    ...updateData,
                    // The new member starts the task from the beginning
                    ...(reassigning ? { status: "open" } : {}),
                    ...(updateData.requiresSupervisorReview !== undefined
                        ? { requiresSupervisorReview: updateData.requiresSupervisorReview === true }
                        : {})
                }
            },
            {
                returnDocument: "after",
                runValidators: true
            }
        );

        if (!updated) {
            throw createServiceError("The task changed at the same time. Please try again", 409);
        }

        if (reassigning && previousAssignee !== String(userId)) {
            await notifySafely(notificationService, {
                recipient: previousAssignee,
                sender: userId,
                source: "user",
                type: "task_updated",
                title: "Task reassigned",
                message: `The task "${updated.title}" was given to another team member.`,
                relatedEntity: { model: "Task", id: updated._id }
            });
        }

        if (String(updated.assignedTo) !== String(userId)) {
            const assigneeChanged = String(task.assignedTo) !== String(updated.assignedTo);

            await notifySafely(notificationService, {
                recipient: updated.assignedTo,
                sender: userId,
                source: "user",
                type: assigneeChanged ? "task_assigned" : "task_updated",
                title: assigneeChanged ? "Task assigned to you" : "Task updated",
                message: assigneeChanged
                    ? `You have been assigned the task: "${updated.title}".`
                    : `The task "${updated.title}" has been updated.`,
                relatedEntity: { model: "Task", id: updated._id }
            });
        }

        return updated;
    };

    // Open task - Assigned member only
    const openTask = async (taskId, userId) => {
        const task = await TaskModel.findById(taskId);

        if (!task) {
            throw createServiceError("Task not found", 404);
        }

        if (task.assignedTo.toString() !== String(userId)) {
            throw createServiceError("You are not assigned to this task", 403);
        }

        if (task.status === "open") {
            task.status = "in_progress";
            await task.save();
        }

        return task;
    };

    // Delete task - Team Leader only
    const deleteTask = async (taskId, userId) => {
        const task = await TaskModel.findById(taskId);

        if (!task) {
            throw createServiceError("Task not found", 404);
        }

        const team = await TeamModel.findById(task.team);

        if (!team) {
            throw createServiceError("Team not found", 404);
        }

        if (!team.isLeader(userId)) {
            throw createServiceError("Only the team leader can delete tasks", 403);
        }

        const session = await mongoose.startSession();
        let submissionFiles = [];
        let deletedTask;

        try {
            await session.withTransaction(async () => {
                const taskInTransaction = await TaskModel.findById(taskId).session(session);

                if (!taskInTransaction) {
                    throw createServiceError("Task not found", 404);
                }

                const submissions = await SubmissionModel.find({ task: taskId })
                    .select("file")
                    .session(session)
                    .lean();

                submissionFiles = submissions
                    .map((submission) => submission.file)
                    .filter((file) => file?.storedName);

                await SubmissionModel.deleteMany({ task: taskId }).session(session);

                const result = await TaskModel.deleteOne({ _id: taskId }).session(session);

                if (result.deletedCount !== 1) {
                    throw createServiceError("Task not found", 404);
                }

                deletedTask = taskInTransaction;
            });
        } finally {
            await session.endSession();
        }

        await Promise.all(submissionFiles.map(async (file) => {
            try {
                await unlink(resolveSubmissionFilePath(file));
            } catch (error) {
                if (error.code !== "ENOENT") {
                    console.error("Submission file cleanup failed:", error.message);
                }
            }
        }));

        return deletedTask;
    };

    return {
        createTask,
        getUserTasks,
        getTeamTasks,
        updateTask,
        openTask,
        deleteTask
    };
};

const taskService = createTaskService({
    TaskModel: Task,
    TeamModel: Team,
    UserModel: User,
    notificationService: createNotification
});

export const createTask = taskService.createTask;
export const getUserTasks = taskService.getUserTasks;
export const getTeamTasks = taskService.getTeamTasks;
export const updateTask = taskService.updateTask;
export const openTask = taskService.openTask;
export const deleteTask = taskService.deleteTask;
