
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import DeviceToken from "../models/deviceToken.model.js";

import {
    registerDeviceToken,
    getActiveDeviceTokens,
    deactivateDeviceToken,
    deactivateAllUserDevices,
    removeDeviceToken,
    updateDeviceLastSeen
} from "../services/deviceToken.service.js";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

// Connect to test database before running tests
before(async () => {
    await connectTestDB();
    await DeviceToken.init();
});

// Disconnect after all tests finish
after(async () => {
    await disconnectTestDB();
});

// Test 1: Register a new device token
test("Should register a new device token", async () => {
    await clearTestDB();

    const userId = new mongoose.Types.ObjectId();

    const deviceToken = await registerDeviceToken(
        userId,
        "test-token-001",
        "android"
    );

    assert.ok(deviceToken._id);
    assert.equal(deviceToken.user.toString(), userId.toString());
    assert.equal(deviceToken.token, "test-token-001");
    assert.equal(deviceToken.platform, "android");
    assert.equal(deviceToken.isActive, true);
});

// Test 2: Update an existing device token
test("Should update an existing device token instead of creating a duplicate", async () => {
    await clearTestDB();

    const firstUserId = new mongoose.Types.ObjectId();
    const secondUserId = new mongoose.Types.ObjectId();

    const firstDevice = await registerDeviceToken(
        firstUserId,
        "test-token-002",
        "android"
    );

    const updatedDevice = await registerDeviceToken(
        secondUserId,
        "test-token-002",
        "web"
    );

    const deviceCount = await DeviceToken.countDocuments();

    assert.equal(deviceCount, 1);
    assert.equal(updatedDevice._id.toString(), firstDevice._id.toString());
    assert.equal(updatedDevice.user.toString(), secondUserId.toString());
    assert.equal(updatedDevice.platform, "web");
    assert.equal(updatedDevice.isActive, true);
});

// Test 3: Get all active device tokens for a user
test("Should get only active device tokens for a user", async () => {
    await clearTestDB();

    const userId = new mongoose.Types.ObjectId();

    await registerDeviceToken(userId, "test-token-003", "android");
    await registerDeviceToken(userId, "test-token-004", "web");
    await registerDeviceToken(userId, "test-token-005", "android");

    await deactivateDeviceToken(userId, "test-token-005");

    const activeDevices = await getActiveDeviceTokens(userId);

    assert.equal(activeDevices.length, 2);
    assert.ok(activeDevices.every(device => device.isActive === true));
});

// Test 4: Deactivate one device token
test("Should deactivate a specific device token", async () => {
    await clearTestDB();

    const userId = new mongoose.Types.ObjectId();

    await registerDeviceToken(userId, "test-token-006", "android");

    const updatedDevice = await deactivateDeviceToken(
        userId,
        "test-token-006"
    );

    assert.ok(updatedDevice);
    assert.equal(updatedDevice.isActive, false);
});

// Test 5: Deactivate all active devices for a user
test("Should deactivate all active devices for a user", async () => {
    await clearTestDB();

    const userId = new mongoose.Types.ObjectId();

    await registerDeviceToken(userId, "test-token-007", "android");
    await registerDeviceToken(userId, "test-token-008", "web");
    await registerDeviceToken(userId, "test-token-009", "android");

    const result = await deactivateAllUserDevices(userId);

    const activeDevices = await getActiveDeviceTokens(userId);

    assert.equal(result.modifiedCount, 3);
    assert.equal(activeDevices.length, 0);
});

// Test 6: Remove a device token
test("Should remove a specific device token", async () => {
    await clearTestDB();

    const userId = new mongoose.Types.ObjectId();

    await registerDeviceToken(userId, "test-token-010", "android");

    const deletedDevice = await removeDeviceToken(
        userId,
        "test-token-010"
    );

    const remainingDevices = await DeviceToken.find({
        user: userId
    });

    assert.ok(deletedDevice);
    assert.equal(deletedDevice.token, "test-token-010");
    assert.equal(remainingDevices.length, 0);
});

// Test 7: Update device last seen time
test("Should update device last seen time", async () => {
    await clearTestDB();

    const userId = new mongoose.Types.ObjectId();

    const device = await registerDeviceToken(
        userId,
        "test-token-011",
        "android"
    );

    const oldLastSeenAt = new Date("2025-01-01T00:00:00.000Z");

    device.lastSeenAt = oldLastSeenAt;
    await device.save();

    const updatedDevice = await updateDeviceLastSeen(
        userId,
        "test-token-011"
    );

    assert.ok(updatedDevice);
    assert.ok(updatedDevice.lastSeenAt > oldLastSeenAt);
});
