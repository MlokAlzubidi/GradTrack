
import express from "express";

import {
    createProject,
    getMyProject,
    updateProject,
    requestSupervisor,
    getSupervisorRequests,
    respondToSupervisorRequest
} from "../controllers/project.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";

const router = express.Router();

router.use(protect);

// Register a graduation project
router.post(
    "/",
    authorizeRoles("student"),
    createProject
);

// View the team's project
router.get(
    "/me",
    authorizeRoles("student"),
    getMyProject
);

// Update project information
router.patch(
    "/me",
    authorizeRoles("student"),
    updateProject
);

// Request supervisor assignment
router.post(
    "/me/supervisor-request",
    authorizeRoles("student"),
    requestSupervisor
);

// View incoming supervisor requests
router.get(
    "/supervisor-requests",
    authorizeRoles("supervisor"),
    getSupervisorRequests
);

// Accept or reject a supervisor request
router.patch(
    "/:projectId/supervisor-request",
    authorizeRoles("supervisor"),
    respondToSupervisorRequest
);

export default router;
