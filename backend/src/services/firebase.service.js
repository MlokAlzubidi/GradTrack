
import { getFirebaseMessaging } from "../config/firebaseAdmin.js";
import { deactivateDeviceToken } from "./deviceToken.service.js";

const INVALID_TOKEN_ERRORS = [
    "messaging/invalid-registration-token",
    "messaging/registration-token-not-registered"
];

export const createFirebaseService = ({
    getMessaging,
    deactivateDeviceToken
}) => {
    const sendPushNotification = async ({
        userId,
        tokens,
        title,
        body,
        data = {}
    }) => {
        if (!Array.isArray(tokens) || tokens.length === 0) {
            return {
                successCount: 0,
                failureCount: 0,
                responses: []
            };
        }

        const messaging = getMessaging();

        const allResponses = [];
        let successCount = 0;
        let failureCount = 0;

        for (let i = 0; i < tokens.length; i += 500) {
            const tokenBatch = tokens.slice(i, i + 500);

            const response = await messaging.sendEachForMulticast({
                tokens: tokenBatch,
                notification: {
                    title,
                    body
                },
                data
            });

            successCount += response.successCount;
            failureCount += response.failureCount;

            allResponses.push(...response.responses);

            await Promise.all(
                response.responses.map(async (result, index) => {
                    if (
                        !result.success &&
                        INVALID_TOKEN_ERRORS.includes(result.error?.code)
                    ) {
                        await deactivateDeviceToken(
                            userId,
                            tokenBatch[index]
                        );
                    }
                })
            );
        }

        return {
            successCount,
            failureCount,
            responses: allResponses
        };
    };

    return { sendPushNotification };
};

// Production configuration
const firebaseService = createFirebaseService({
    getMessaging: getFirebaseMessaging,
    deactivateDeviceToken
});

export const sendPushNotification =
    firebaseService.sendPushNotification;
