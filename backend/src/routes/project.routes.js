
import express from "express";

import {
    createProject,
    getMyProject,
    updateProject,
    requestSupervisor,
    getSupervisorRequests,
    getSupervisedProjects,
    respondToSupervisorRequest
} from "../controllers/project.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/authorize.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
    createProjectSchema,
    updateProjectSchema,
    supervisorRequestSchema,
    supervisorDecisionSchema
} from "../validators/project.validator.js";

const router = express.Router();

router.use(protect);

// Register a graduation project
router.post(
    "/",
    authorizeRoles("student"),
    validate(createProjectSchema),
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
    validate(updateProjectSchema),
    updateProject
);

// Request supervisor assignment
router.post(
    "/me/supervisor-request",
    authorizeRoles("student"),
    validate(supervisorRequestSchema),
    requestSupervisor
);

// View incoming supervisor requests
router.get(
    "/supervised",
    authorizeRoles("supervisor"),
    getSupervisedProjects
);

router.get(
    "/supervisor-requests",
    authorizeRoles("supervisor"),
    getSupervisorRequests
);

// Accept or reject a supervisor request
router.patch(
    "/:projectId/supervisor-request",
    authorizeRoles("supervisor"),
    validate(supervisorDecisionSchema),
    respondToSupervisorRequest
);

export default router;
