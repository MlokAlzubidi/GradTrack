import express from "express";

import {
    getNotificationsController,
    markNotificationAsReadController,
    deleteNotificationController
} from "../controllers/notification.controller.js";

import { protect } from "../middleware/auth.middleware.js";

const router = express.Router();

// Get current user's notifications
router.get(
    "/",
    protect,
    getNotificationsController
);

// Mark a notification as read
router.patch(
    "/:notificationId/read",
    protect,
    markNotificationAsReadController
);

// Delete a notification
router.delete(
    "/:notificationId",
    protect,
    deleteNotificationController
);

export default router;