
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import DeviceToken from "../models/deviceToken.model.js";
import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

// Connect to the test database before running tests
before(async () => {
    await connectTestDB();
    await DeviceToken.init();
});

// Disconnect from the test database after all tests finish
after(async () => {
    await disconnectTestDB();
});

// Test 1: DeviceToken should be saved in database
test("DeviceToken should be saved in database", async () => {
    await clearTestDB();

    const deviceToken = new DeviceToken({
        user: new mongoose.Types.ObjectId(),
        token: "test-fcm-token-001",
        platform: "android"
    });

    const savedDeviceToken = await deviceToken.save();

    assert.ok(savedDeviceToken._id);
});

// Test 2: DeviceToken should be retrieved from database
test("DeviceToken should be retrieved from database", async () => {
    await clearTestDB();

    const deviceToken = new DeviceToken({
        user: new mongoose.Types.ObjectId(),
        token: "test-fcm-token-002",
        platform: "web"
    });

    const savedDeviceToken = await deviceToken.save();

    const foundDeviceToken = await DeviceToken.findById(
        savedDeviceToken._id
    );

    assert.ok(foundDeviceToken);
    assert.equal(foundDeviceToken.token, "test-fcm-token-002");
});

// Test 3: DeviceToken should have default values
test("DeviceToken should have default values", async () => {
    const deviceToken = new DeviceToken({
        user: new mongoose.Types.ObjectId(),
        token: "test-fcm-token-003",
        platform: "android"
    });

    assert.equal(deviceToken.isActive, true);
    assert.ok(deviceToken.lastSeenAt instanceof Date);

    await deviceToken.validate();
});

// Test 4: DeviceToken should fail when required fields are missing
test("DeviceToken should fail when required fields are missing", async () => {
    const deviceToken = new DeviceToken({});

    await assert.rejects(
        deviceToken.validate()
    );
});

// Test 5: DeviceToken should reject an invalid platform
test("DeviceToken should reject an invalid platform", async () => {
    const deviceToken = new DeviceToken({
        user: new mongoose.Types.ObjectId(),
        token: "test-fcm-token-005",
        platform: "ios"
    });

    await assert.rejects(
        deviceToken.validate()
    );
});

// Test 6: DeviceToken should trim token
test("DeviceToken should trim token", async () => {
    const deviceToken = new DeviceToken({
        user: new mongoose.Types.ObjectId(),
        token: "   test-fcm-token-006   ",
        platform: "android"
    });

    assert.equal(deviceToken.token, "test-fcm-token-006");

    await deviceToken.validate();
});

// Test 7: DeviceToken should accept all allowed platforms
test("DeviceToken should accept all allowed platforms", async () => {
    const allowedPlatforms = ["android", "web"];

    for (const platform of allowedPlatforms) {
        const deviceToken = new DeviceToken({
            user: new mongoose.Types.ObjectId(),
            token: `test-token-${platform}`,
            platform
        });

        await deviceToken.validate();
    }
});

// Test 8: DeviceToken should allow updating isActive
test("DeviceToken should update isActive status", async () => {
    await clearTestDB();

    const deviceToken = new DeviceToken({
        user: new mongoose.Types.ObjectId(),
        token: "test-fcm-token-008",
        platform: "android"
    });

    const savedDeviceToken = await deviceToken.save();

    savedDeviceToken.isActive = false;
    await savedDeviceToken.save();

    const updatedDeviceToken = await DeviceToken.findById(
        savedDeviceToken._id
    );

    assert.equal(updatedDeviceToken.isActive, false);
});

// Test 9: DeviceToken should reject duplicate tokens
test("DeviceToken should reject duplicate tokens", async () => {
    await clearTestDB();

    const userId = new mongoose.Types.ObjectId();

    await DeviceToken.create({
        user: userId,
        token: "duplicate-fcm-token",
        platform: "android"
    });

    await assert.rejects(
        DeviceToken.create({
            user: userId,
            token: "duplicate-fcm-token",
            platform: "web"
        }),
        (error) => error.code === 11000
    );
});

// Test 10: DeviceToken should contain the required indexes
test("DeviceToken should have the required indexes", async () => {
    const indexes = DeviceToken.schema.indexes();

    assert.ok(
        indexes.some(([fields, options]) =>
            fields.token === 1 && options.unique === true
        )
    );

    assert.ok(
        indexes.some(([fields]) =>
            fields.user === 1 && fields.isActive === 1
        )
    );
});
