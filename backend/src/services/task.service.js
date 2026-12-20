
import Task from "../models/task.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";

const createServiceError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Create task service with injectable dependencies
export const createTaskService = ({
    TaskModel,
    TeamModel,
    UserModel
}) => {

    // Create a new task - Team Leader only
    const createTask = async (taskData, userId) => {
        const team = await TeamModel.findById(taskData.team);

        if (!team) {
            throw createServiceError("Team not found", 404);
        }

        if (!team.isLeader(userId)) {
            throw createServiceError(
                "Only the team leader can create tasks",
                403
            );
        }

        const user = await UserModel.findById(taskData.assignedTo);

        if (!user) {
            throw createServiceError("User not found", 404);
        }

        const isMember =
            team.isLeader(taskData.assignedTo) ||
            team.hasMember(taskData.assignedTo);

        if (!isMember) {
            throw createServiceError(
                "Assigned user is not a member of this team",
                400
            );
        }

        const task = new TaskModel(taskData);

        await task.save();

        return task;
    };

    // Get tasks assigned to the authenticated user
    const getUserTasks = async (userId) => {
        return await TaskModel.find({
            assignedTo: userId
        }).sort({ createdAt: -1 });
    };

    // Get team tasks - Team Leader only
    const getTeamTasks = async (teamId, userId) => {
        const team = await TeamModel.findById(teamId);

        if (!team) {
            throw createServiceError("Team not found", 404);
        }

        if (!team.isLeader(userId)) {
            throw createServiceError(
                "Only the team leader can view team tasks",
                403
            );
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
            throw createServiceError(
                "Only the team leader can update tasks",
                403
            );
        }

        return await TaskModel.findByIdAndUpdate(
            taskId,
            updateData,
            {
                returnDocument: "after",
                runValidators: true
            }
        );
    };

    // Open task - Assigned member only
    const openTask = async (taskId, userId) => {
        const task = await TaskModel.findById(taskId);

        if (!task) {
            throw createServiceError("Task not found", 404);
        }

        if (task.assignedTo.toString() !== String(userId)) {
            throw createServiceError(
                "You are not assigned to this task",
                403
            );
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
            throw createServiceError(
                "Only the team leader can delete tasks",
                403
            );
        }

        return await TaskModel.findByIdAndDelete(taskId);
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

// Production service
const taskService = createTaskService({
    TaskModel: Task,
    TeamModel: Team,
    UserModel: User
});

export const createTask = taskService.createTask;
export const getUserTasks = taskService.getUserTasks;
export const getTeamTasks = taskService.getTeamTasks;
export const updateTask = taskService.updateTask;
export const openTask = taskService.openTask;
export const deleteTask = taskService.deleteTask;
