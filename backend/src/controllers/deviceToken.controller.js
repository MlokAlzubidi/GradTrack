
import {
    registerDeviceToken,
    getActiveDeviceTokens,
    deactivateDeviceToken,
    deactivateAllUserDevices,
    removeDeviceToken,
    updateDeviceLastSeen
} from "../services/deviceToken.service.js";

// Register or update a device token
export const registerDevice = async (req, res) => {
    try {
        const { token, platform } = req.body;
        const userId = req.user.userId;// Get the authenticated user's ID from the request

        const deviceToken = await registerDeviceToken(
            userId,
            token,
            platform
        );

        return res.status(200).json({
            success: true,
            message: "Device registered successfully.",
            deviceToken
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This device token is already registered."
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: "Invalid device token data.",
                errors: Object.values(error.errors).map((item) => ({
                    field: item.path,
                    message: item.message
                }))
            });
        }

        console.error("Register device error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to register device."
        });
    }
};


// Get all active devices for the current user
export const getMyActiveDevices = async (req, res) => {
    try {
        const userId = req.user.userId;

        const devices = await getActiveDeviceTokens(userId);

        return res.status(200).json({
            success: true,
            message: "Active devices retrieved successfully.",
            devices
        });

    } catch (error) {
        console.error("Get active devices error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve active devices."
        });
    }
};


// Deactivate a specific device
export const deactivateDevice = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { token } = req.body;

        const deviceToken = await deactivateDeviceToken(userId, token);

        if (!deviceToken) {
            return res.status(404).json({
                success: false,
                message: "Device not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Device deactivated successfully.",
            deviceToken
        });

    } catch (error) {
        console.error("Deactivate device error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to deactivate device."
        });
    }
};


// Deactivate all devices for the current user
export const deactivateAllDevices = async (req, res) => {
    try {
        const userId = req.user.userId;

        const result = await deactivateAllUserDevices(userId);

        return res.status(200).json({
            success: true,
            message: "All devices deactivated successfully.",
            modifiedCount: result.modifiedCount
        });

    } catch (error) {
        console.error("Deactivate all devices error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to deactivate all devices."
        });
    }
};


// Remove a specific device token
export const removeDevice = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { token } = req.body;

        const deletedDevice = await removeDeviceToken(userId, token);

        if (!deletedDevice) {
            return res.status(404).json({
                success: false,
                message: "Device not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Device removed successfully."
        });

    } catch (error) {
        console.error("Remove device error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to remove device."
        });
    }
};


// Update the last seen time of a specific device
export const updateDeviceLastSeenTime = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { token } = req.body;

        const deviceToken = await updateDeviceLastSeen(userId, token);

        if (!deviceToken) {
            return res.status(404).json({
                success: false,
                message: "Device not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Device last seen time updated successfully.",
            deviceToken
        });

    } catch (error) {
        console.error("Update device last seen error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to update device last seen time."
        });
    }
};
