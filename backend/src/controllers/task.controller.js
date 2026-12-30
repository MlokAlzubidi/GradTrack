
import {
    createTask,
    getUserTasks,
    getTeamTasks,
    updateTask,
    openTask,
    deleteTask
} from "../services/task.service.js";

// Create a new task
const createTaskController = async (req, res, next) => {
    try {
        const taskData = req.body;
        const userId = req.user.userId;

        const task = await createTask(taskData, userId);

        return res.status(201).json({
            success: true,
            message: "Task created successfully",
            data: task
        });
    } catch (error) {
        return next(error);
    }
};

// Get tasks assigned to the authenticated user
const getUserTasksController = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        const tasks = await getUserTasks(userId);

        return res.status(200).json({
            success: true,
            data: tasks
        });
    } catch (error) {
        return next(error);
    }
};

// Get tasks belonging to a team - Team Leader only
const getTeamTasksController = async (req, res, next) => {
    try {
        const teamId = req.params.teamId;
        const userId = req.user.userId;

        const tasks = await getTeamTasks(teamId, userId);

        return res.status(200).json({
            success: true,
            data: tasks
        });
    } catch (error) {
        return next(error);
    }
};

// Update task details - Team Leader only
const updateTaskController = async (req, res, next) => {
    try {
        const taskId = req.params.taskId;
        const userId = req.user.userId;
        const updateData = req.body;

        const task = await updateTask(taskId, updateData, userId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Task updated successfully",
            data: task
        });
    } catch (error) {
        return next(error);
    }
};

const openTaskController = async (req, res, next) => {
    try {
        const taskId = req.params.taskId;
        const userId = req.user.userId;

        const task = await openTask(taskId, userId);

        return res.status(200).json({
            message: "Task opened successfully",
            task
        });
    } catch (error) {
        return next(error);
    }
};

// Delete task - Team Leader only
const deleteTaskController = async (req, res, next) => {
    try {
        const taskId = req.params.taskId;
        const userId = req.user.userId;

        const task = await deleteTask(taskId, userId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Task deleted successfully"
        });
    } catch (error) {
        return next(error);
    }
};

export {
    createTaskController,
    getUserTasksController,
    getTeamTasksController,
    updateTaskController,
    openTaskController,
    deleteTaskController
};
