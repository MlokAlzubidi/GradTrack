
import mongoose from "mongoose";

const deviceTokenSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        token: {
            type: String,
            required: true,
            trim: true
        },

        platform: {
            type: String,
            enum: ["android", "web"],
            required: true
        },

        isActive: {
            type: Boolean,
            default: true
        },

        lastSeenAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

// Each FCM token must belong to only one device record.
deviceTokenSchema.index(
    { token: 1 },
    { unique: true }
);

// Quickly retrieve all active devices belonging to a user.
deviceTokenSchema.index({
    user: 1,
    isActive: 1
});

const DeviceToken = mongoose.model(
    "DeviceToken",
    deviceTokenSchema
);

export default DeviceToken;
