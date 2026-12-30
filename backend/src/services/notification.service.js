
import Notification from "../models/notification.model.js";
import { getActiveDeviceTokens } from "./deviceToken.service.js";
import { sendPushNotification } from "./firebase.service.js";

// Create notification service with injectable dependencies
export const createNotificationService = ({
    getActiveDeviceTokens,
    sendPushNotification
}) => {

    // Create and send a notification
    const createNotification = async (notificationData) => {
        const notification = new Notification(notificationData);

        // 1. Save notification in MongoDB
        await notification.save();

        // 2. Get recipient's active devices
        const devices = await getActiveDeviceTokens(
            notification.recipient
        );

        // 3. Extract FCM tokens
        const tokens = devices.map((device) => device.token);

        // 4. Send push notification if devices exist
        if (tokens.length > 0) {
            try {
                await sendPushNotification({
                    userId: notification.recipient,
                    tokens,
                    title: notification.title,
                    body: notification.message,
                    data: {
                        notificationId: notification._id.toString(),
                        type: String(notification.type)
                    }
                });
            } catch (error) {
                console.error("Push notification failed:", error.message);
            }
        }

        return notification;
    };

    // Get all notifications for a specific user
    const getNotifications = async (userId) => {
        return await Notification.find({
            recipient: userId
        }).sort({ createdAt: -1 });
    };

    // Mark a notification as read
    const markNotificationAsRead = async (notificationId, userId) => {
        return await Notification.findOneAndUpdate(
            {
                _id: notificationId,
                recipient: userId
            },
            {
                isRead: true
            },
            {
                new: true,
                runValidators: true
            }
        );
    };

    // Delete a notification
    const deleteNotification = async (notificationId, userId) => {
        return await Notification.findOneAndDelete({
            _id: notificationId,
            recipient: userId
        });
    };

    return {
        createNotification,
        getNotifications,
        markNotificationAsRead,
        deleteNotification
    };
};

// Production service
const notificationService = createNotificationService({
    getActiveDeviceTokens,
    sendPushNotification
});

export const createNotification =
    notificationService.createNotification;

export const getNotifications =
    notificationService.getNotifications;

export const markNotificationAsRead =
    notificationService.markNotificationAsRead;

export const deleteNotification =
    notificationService.deleteNotification;
