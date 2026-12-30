
import express from "express";

import {
    registerDevice,
    getMyActiveDevices,
    deactivateDevice,
    deactivateAllDevices,
    removeDevice,
    updateDeviceLastSeenTime
} from "../controllers/deviceToken.controller.js";

import { protect } from "../middleware/auth.middleware.js";

const router = express.Router();

// Register a device
router.post("/", protect, registerDevice);

// Get all active devices for the current user
router.get("/", protect, getMyActiveDevices);

// Deactivate a specific device
router.patch("/deactivate", protect, deactivateDevice);

// Deactivate all devices
router.patch("/deactivate-all", protect, deactivateAllDevices);

// Remove a specific device
router.delete("/", protect, removeDevice);

// Update device last seen time
router.patch("/last-seen", protect, updateDeviceLastSeenTime);

export default router;
