
import express from "express";

import {
    createTaskController,
    getUserTasksController,
    getTeamTasksController,
    updateTaskController,
    openTaskController,
    deleteTaskController
} from "../controllers/task.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";

import {
    createTaskSchema,
    updateTaskSchema
} from "../validators/task.validator.js";

const router = express.Router();

// Create a new task
router.post(
    "/",
    protect,
    validate(createTaskSchema),
    createTaskController
);

// Get tasks assigned to the authenticated user
router.get(
    "/",
    protect,
    getUserTasksController
);

// Get tasks belonging to a team - Team Leader only
router.get(
    "/team/:teamId",
    protect,
    getTeamTasksController
);

// Update task details - Team Leader only
router.patch(
    "/:taskId",
    protect,
    validate(updateTaskSchema),
    updateTaskController
);

// Open a task - Assigned member only
router.patch(
    "/:taskId/open",
    protect,
    openTaskController
);

// Delete task - Team Leader only
router.delete(
    "/:taskId",
    protect,
    deleteTaskController
);

export default router;
