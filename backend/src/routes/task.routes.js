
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
import { authorizeRoles } from "../middleware/authorize.middleware.js";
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
    authorizeRoles("student"),
    validate(createTaskSchema),
    createTaskController
);

// Get tasks assigned to the authenticated user
router.get(
    "/",
    protect,
    authorizeRoles("student"),
    getUserTasksController
);

// Get tasks belonging to a team - Team Leader only
router.get(
    "/team/:teamId",
    protect,
    authorizeRoles("student"),
    getTeamTasksController
);

// Update task details - Team Leader only
router.patch(
    "/:taskId",
    protect,
    authorizeRoles("student"),
    validate(updateTaskSchema),
    updateTaskController
);

// Open a task - Assigned member only
router.patch(
    "/:taskId/open",
    protect,
    authorizeRoles("student"),
    openTaskController
);

// Delete task - Team Leader only
router.delete(
    "/:taskId",
    protect,
    authorizeRoles("student"),
    deleteTaskController
);

export default router;
