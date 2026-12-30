
import test from "node:test";
import assert from "node:assert/strict";

import {
    createFirebaseService
} from "../services/firebase.service.js";

// Helper to create fake Firebase responses
const createResponse = (results) => ({
    successCount: results.filter((r) => r.success).length,
    failureCount: results.filter((r) => !r.success).length,
    responses: results
});

// Test 1: Empty tokens
test("should return empty results when tokens are empty", async () => {
    let messagingCalled = false;

    const service = createFirebaseService({
        getMessaging: () => {
            messagingCalled = true;
        },
        deactivateDeviceToken: async () => {}
    });

    const result = await service.sendPushNotification({
        userId: "user1",
        tokens: [],
        title: "Test",
        body: "Message"
    });

    assert.equal(messagingCalled, false);
    assert.equal(result.successCount, 0);
    assert.equal(result.failureCount, 0);
    assert.deepEqual(result.responses, []);
});

// Test 2: Successful sending
test("should send push notification successfully", async () => {
    let receivedMessage;

    const service = createFirebaseService({
        getMessaging: () => ({
            sendEachForMulticast: async (message) => {
                receivedMessage = message;

                return createResponse([
                    { success: true },
                    { success: true }
                ]);
            }
        }),
        deactivateDeviceToken: async () => {
            assert.fail("No token should be deactivated");
        }
    });

    const result = await service.sendPushNotification({
        userId: "user1",
        tokens: ["token1", "token2"],
        title: "New Task",
        body: "A new task was created",
        data: { type: "task_created" }
    });

    assert.equal(receivedMessage.tokens.length, 2);
    assert.equal(receivedMessage.notification.title, "New Task");
    assert.equal(receivedMessage.notification.body, "A new task was created");

    assert.equal(result.successCount, 2);
    assert.equal(result.failureCount, 0);
    assert.equal(result.responses.length, 2);
});

// Test 3: Invalid token should be deactivated
test("should deactivate invalid registration tokens", async () => {
    const deactivatedTokens = [];

    const service = createFirebaseService({
        getMessaging: () => ({
            sendEachForMulticast: async () =>
                createResponse([
                    { success: true },
                    {
                        success: false,
                        error: {
                            code: "messaging/registration-token-not-registered"
                        }
                    }
                ])
        }),
        deactivateDeviceToken: async (userId, token) => {
            deactivatedTokens.push({ userId, token });
        }
    });

    const result = await service.sendPushNotification({
        userId: "user1",
        tokens: ["valid-token", "invalid-token"],
        title: "Test",
        body: "Message"
    });

    assert.equal(result.successCount, 1);
    assert.equal(result.failureCount, 1);

    assert.deepEqual(deactivatedTokens, [
        {
            userId: "user1",
            token: "invalid-token"
        }
    ]);
});

// Test 4: Temporary errors should not deactivate tokens
test("should not deactivate tokens for temporary Firebase errors", async () => {
    let deactivationCalled = false;

    const service = createFirebaseService({
        getMessaging: () => ({
            sendEachForMulticast: async () =>
                createResponse([
                    {
                        success: false,
                        error: {
                            code: "messaging/server-unavailable"
                        }
                    }
                ])
        }),
        deactivateDeviceToken: async () => {
            deactivationCalled = true;
        }
    });

    const result = await service.sendPushNotification({
        userId: "user1",
        tokens: ["token1"],
        title: "Test",
        body: "Message"
    });

    assert.equal(result.failureCount, 1);
    assert.equal(deactivationCalled, false);
});

// Test 5: More than 500 tokens should be sent in batches
test("should split more than 500 tokens into multiple batches", async () => {
    const batchSizes = [];

    const service = createFirebaseService({
        getMessaging: () => ({
            sendEachForMulticast: async (message) => {
                batchSizes.push(message.tokens.length);

                return createResponse(
                    message.tokens.map(() => ({ success: true }))
                );
            }
        }),
        deactivateDeviceToken: async () => {}
    });

    const tokens = Array.from(
        { length: 600 },
        (_, index) => `token-${index}`
    );

    const result = await service.sendPushNotification({
        userId: "user1",
        tokens,
        title: "Test",
        body: "Message"
    });

    assert.deepEqual(batchSizes, [500, 100]);
    assert.equal(result.successCount, 600);
    assert.equal(result.failureCount, 0);
    assert.equal(result.responses.length, 600);
});
