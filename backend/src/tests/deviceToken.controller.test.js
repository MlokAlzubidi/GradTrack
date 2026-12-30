
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import DeviceToken from "../models/deviceToken.model.js";

import {
    registerDevice,
    getMyActiveDevices,
    deactivateDevice,
    deactivateAllDevices,
    removeDevice,
    updateDeviceLastSeenTime
} from "../controllers/deviceToken.controller.js";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

// Mock Express response
const createResponse = () => {
    const res = {
        statusCode: null,
        body: null,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.body = data;
            return this;
        }
    };

    return res;
};

// Test data
let userId;

before(async () => {
    await connectTestDB();
});

beforeEach(async () => {
    await clearTestDB();
    userId = new mongoose.Types.ObjectId();
});

after(async () => {
    await disconnectTestDB();
});


// 1. Register a device
test("should register a device successfully", async () => {
    const req = {
        user: { userId },
        body: {
            token: "controller-token-001",
            platform: "android"
        }
    };

    const res = createResponse();

    await registerDevice(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.deviceToken.token, "controller-token-001");

    const savedDevice = await DeviceToken.findOne({
        token: "controller-token-001"
    });

    assert.ok(savedDevice);
    assert.equal(savedDevice.user.toString(), userId.toString());
});


// 2. Get active devices
test("should retrieve active devices for the current user", async () => {
    await DeviceToken.create([
        {
            user: userId,
            token: "active-token-001",
            platform: "android",
            isActive: true
        },
        {
            user: userId,
            token: "inactive-token-001",
            platform: "web",
            isActive: false
        }
    ]);

    const req = {
        user: { userId }
    };

    const res = createResponse();

    await getMyActiveDevices(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.devices.length, 1);
    assert.equal(res.body.devices[0].token, "active-token-001");
});


// 3. Deactivate a device
test("should deactivate a specific device", async () => {
    await DeviceToken.create({
        user: userId,
        token: "deactivate-token-001",
        platform: "android"
    });

    const req = {
        user: { userId },
        body: {
            token: "deactivate-token-001"
        }
    };

    const res = createResponse();

    await deactivateDevice(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.deviceToken.isActive, false);
});


// 4. Return 404 when device is not found
test("should return 404 when deactivating a non-existing device", async () => {
    const req = {
        user: { userId },
        body: {
            token: "missing-token"
        }
    };

    const res = createResponse();

    await deactivateDevice(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
});


// 5. Deactivate all devices
test("should deactivate all active devices for the current user", async () => {
    await DeviceToken.create([
        {
            user: userId,
            token: "device-001",
            platform: "android",
            isActive: true
        },
        {
            user: userId,
            token: "device-002",
            platform: "web",
            isActive: true
        }
    ]);

    const req = {
        user: { userId }
    };

    const res = createResponse();

    await deactivateAllDevices(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.modifiedCount, 2);

    const devices = await DeviceToken.find({ user: userId });

    assert.equal(devices.every((device) => !device.isActive), true);
});


// 6. Remove a device
test("should remove a specific device", async () => {
    await DeviceToken.create({
        user: userId,
        token: "remove-token-001",
        platform: "android"
    });

    const req = {
        user: { userId },
        body: {
            token: "remove-token-001"
        }
    };

    const res = createResponse();

    await removeDevice(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);

    const deletedDevice = await DeviceToken.findOne({
        token: "remove-token-001"
    });

    assert.equal(deletedDevice, null);
});


// 7. Update device last seen time
test("should update device last seen time", async () => {
    const oldDate = new Date("2020-01-01");

    await DeviceToken.create({
        user: userId,
        token: "last-seen-token-001",
        platform: "android",
        lastSeenAt: oldDate
    });

    const req = {
        user: { userId },
        body: {
            token: "last-seen-token-001"
        }
    };

    const res = createResponse();

    await updateDeviceLastSeenTime(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);

    const updatedDevice = await DeviceToken.findOne({
        token: "last-seen-token-001"
    });

    assert.ok(updatedDevice.lastSeenAt > oldDate);
});
