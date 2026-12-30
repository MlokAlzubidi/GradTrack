
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import jwt from "jsonwebtoken";

import mongoose from "mongoose";

import createApp from "../app.js";
import User from "../models/user.model.js";
import DeviceToken from "../models/deviceToken.model.js";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

// JWT configuration for tests
process.env.JWT_SECRET ??= "test-jwt-secret-for-gradtrack";

// Create Express app
const app = createApp();

// Test variables
let userId;
let authToken;

// Connect to test database
before(async () => {
    await connectTestDB();
});

// Prepare a fresh user before every test
beforeEach(async () => {
    await clearTestDB();

    const user = await User.create({
        fullName: "Test Student",
        universityId: "12345678901",
        password: "Password123",
        role: "student"
    });

    userId = user._id.toString();

    authToken = jwt.sign(
        {
            userId,
            role: user.role,
            tokenVersion: user.tokenVersion
        },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256"
        }
    );
});

// Disconnect after all tests
after(async () => {
    await disconnectTestDB();
});


// 1. Register a device
test("POST /api/device-tokens should register a device", async () => {
    const response = await request(app)
        .post("/api/device-tokens")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
            token: "routes-token-001",
            platform: "android"
        });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    assert.equal(
        response.body.deviceToken.token,
        "routes-token-001"
    );

    const savedDevice = await DeviceToken.findOne({
        token: "routes-token-001"
    });

    assert.ok(savedDevice);
    assert.equal(savedDevice.user.toString(), userId);
});


// 2. Get active devices
test("GET /api/device-tokens should return active devices only", async () => {
    await DeviceToken.create([
        {
            user: userId,
            token: "routes-active-001",
            platform: "android",
            isActive: true
        },
        {
            user: userId,
            token: "routes-inactive-001",
            platform: "web",
            isActive: false
        }
    ]);

    const response = await request(app)
        .get("/api/device-tokens")
        .set("Authorization", `Bearer ${authToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.devices.length, 1);

    assert.equal(
        response.body.devices[0].token,
        "routes-active-001"
    );
});


// 3. Deactivate a specific device
test("PATCH /api/device-tokens/deactivate should deactivate a device", async () => {
    await DeviceToken.create({
        user: userId,
        token: "routes-deactivate-001",
        platform: "android"
    });

    const response = await request(app)
        .patch("/api/device-tokens/deactivate")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
            token: "routes-deactivate-001"
        });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.deviceToken.isActive, false);
});


// 4. Deactivate all devices
test("PATCH /api/device-tokens/deactivate-all should deactivate all devices", async () => {
    await DeviceToken.create([
        {
            user: userId,
            token: "routes-device-001",
            platform: "android"
        },
        {
            user: userId,
            token: "routes-device-002",
            platform: "web"
        }
    ]);

    const response = await request(app)
        .patch("/api/device-tokens/deactivate-all")
        .set("Authorization", `Bearer ${authToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.modifiedCount, 2);

    const devices = await DeviceToken.find({
        user: userId
    });

    assert.equal(
        devices.every((device) => device.isActive === false),
        true
    );
});


// 5. Remove a specific device
test("DELETE /api/device-tokens should remove a device", async () => {
    await DeviceToken.create({
        user: userId,
        token: "routes-remove-001",
        platform: "android"
    });

    const response = await request(app)
        .delete("/api/device-tokens")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
            token: "routes-remove-001"
        });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    const deletedDevice = await DeviceToken.findOne({
        token: "routes-remove-001"
    });

    assert.equal(deletedDevice, null);
});


// 6. Update device last seen time
test("PATCH /api/device-tokens/last-seen should update last seen time", async () => {
    const oldDate = new Date("2020-01-01");

    await DeviceToken.create({
        user: userId,
        token: "routes-last-seen-001",
        platform: "android",
        lastSeenAt: oldDate
    });

    const response = await request(app)
        .patch("/api/device-tokens/last-seen")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
            token: "routes-last-seen-001"
        });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    const updatedDevice = await DeviceToken.findOne({
        token: "routes-last-seen-001"
    });

    assert.ok(updatedDevice.lastSeenAt > oldDate);
});


// 7. Reject requests without authentication
test("should reject requests without an authentication token", async () => {
    const response = await request(app)
        .get("/api/device-tokens");

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
});
