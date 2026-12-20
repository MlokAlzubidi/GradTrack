
import Task from "../models/task.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";

// Create task service with injectable dependencies
export const createTaskService = ({
    TaskModel,
    TeamModel,
    UserModel
}) => {

    // Create a new task - Team Leader only
    const createTask = async (taskData, userId) => {

        // 1. Check if team exists
        const team = await TeamModel.findById(taskData.team);

        if (!team) {
            throw new Error("Team not found");
        }

        // 2. Check if requester is the team leader
        if (!team.isLeader(userId)) {
            throw new Error("Only the team leader can create tasks");
        }

        // 3. Check if assigned user exists
        const user = await UserModel.findById(taskData.assignedTo);

        if (!user) {
            throw new Error("User not found");
        }

        // 4. Check if assigned user belongs to the team
        const isMember =
            team.isLeader(taskData.assignedTo) ||
            team.hasMember(taskData.assignedTo);

        if (!isMember) {
            throw new Error(
                "Assigned user is not a member of this team"
            );
        }

        // 5. Create and save task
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
            throw new Error("Team not found");
        }

        if (!team.isLeader(userId)) {
            throw new Error("Only the team leader can view team tasks");
        }

        return await TaskModel.find({
            team: teamId
        }).sort({ createdAt: -1 });
    };

    // Update task details - Team Leader only
    const updateTask = async (taskId, updateData, userId) => {
        const task = await TaskModel.findById(taskId);

        if (!task) {
            throw new Error("Task not found");
        }

        const team = await TeamModel.findById(task.team);

        if (!team) {
            throw new Error("Team not found");
        }

        if (!team.isLeader(userId)) {
            throw new Error("Only the team leader can update tasks");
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
    const openTask = async (taskId, userId) => {
    const task = await TaskModel.findById(taskId);

    if (!task) {
        throw new Error("Task not found");
    }

    if (task.assignedTo.toString() !== String(userId)) {
        throw new Error("You are not assigned to this task");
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
            throw new Error("Task not found");
        }

        const team = await TeamModel.findById(task.team);

        if (!team) {
            throw new Error("Team not found");
        }

        if (!team.isLeader(userId)) {
            throw new Error("Only the team leader can delete tasks");
        }

        return await TaskModel.findByIdAndDelete(taskId);
    };
    // Update task status - Team Leader only
const updateTaskStatus = async (taskId, status, userId) => {
    const task = await TaskModel.findById(taskId);

    if (!task) {
        throw new Error("Task not found");
    }

    const team = await TeamModel.findById(task.team);

    if (!team) {
        throw new Error("Team not found");
    }

    if (!team.isLeader(userId)) {
        throw new Error("Only the team leader can update task status");
    }

    task.status = status;
    await task.save();

    return task;
};

    return {
        createTask,
        getUserTasks,
        getTeamTasks,
        updateTask,
        openTask,
        deleteTask,
        updateTaskStatus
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
export const updateTaskStatus = taskService.updateTaskStatus;
