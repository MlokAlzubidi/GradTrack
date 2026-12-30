
import mongoose from "mongoose";
import DeviceToken from "../models/deviceToken.model.js";

// 1. Register or update a device token
export const registerDeviceToken = async (userId, token, platform) => {
    const deviceToken = await DeviceToken.findOneAndUpdate(
        { token },
        {
            $set: {
                user: userId,
                platform,
                isActive: true,
                lastSeenAt: new Date()
            }
        },
        {
            upsert: true,
            returnDocument: "after",
            runValidators: true,
            setDefaultsOnInsert: true
        }
    );

    return deviceToken;
};

// 2. Get all active device tokens for a user
export const getActiveDeviceTokens = async (userId) => {
    return await DeviceToken.find({
        user: userId,
        isActive: true
    });
};

// 3. Deactivate a device token
export const deactivateDeviceToken = async (userId, token) => {
    return await DeviceToken.findOneAndUpdate(
        {
            user: userId,
            token
        },
        {
            $set: {
                isActive: false
            }
        },
        {
            returnDocument: "after"//to return the updated document
        }
    );
};

// 4. Deactivate all device tokens for a user
export const deactivateAllUserDevices = async (userId) => {
    return await DeviceToken.updateMany(
        {
            user: userId,
            isActive: true
        },
        {
            $set: {
                isActive: false
            }
        }
    );
};

// 5. Remove a device token
export const removeDeviceToken = async (userId, token) => {
    return await DeviceToken.findOneAndDelete({
        user: userId,
        token
    });
};

// 6. Update the last seen time
export const updateDeviceLastSeen = async (userId, token) => {
    return await DeviceToken.findOneAndUpdate(
        {
            user: userId,
            token
        },
        {
            $set: {
                lastSeenAt: new Date()
            }
        },
        {
            returnDocument: "after"
        }
    );
};
