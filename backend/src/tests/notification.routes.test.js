
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import createApp from "../app.js";
import User from "../models/user.model.js";
import Notification from "../models/notification.model.js";
import generateToken from "../utils/generateToken.js";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

// Create the Express application
const app = createApp();

let student;
let anotherStudent;
let token;
let anotherToken;

// Connect to the test database before running tests
before(async () => {
    await connectTestDB();
});

// Clear the database and create test users before each test
beforeEach(async () => {
    await clearTestDB();

    student = await User.create({
        fullName: "Test Student",
        universityId: "12345678901",
        password: "Password123",
        role: "student"
    });

    anotherStudent = await User.create({
        fullName: "Another Student",
        universityId: "12345678902",
        password: "Password123",
        role: "student"
    });

    token = generateToken(student);
    anotherToken = generateToken(anotherStudent);
});

// Disconnect after all tests finish
after(async () => {
    await disconnectTestDB();
});

// Helper function to create a valid notification
const createTestNotification = async (recipientId) => {
    return await Notification.create({
        recipient: recipientId,
        sender: null,
        type: "task_created",
        title: "New Task",
        message: "A new task has been created.",
        relatedEntity: {
            model: "Task",
            id: new mongoose.Types.ObjectId()
        },
        source: "system"
    });
};

// Test 1: Authenticated user can get their notifications
test("GET /api/notifications - should return current user's notifications", async () => {
    // Create one notification for each student
    await createTestNotification(student._id);
    await createTestNotification(anotherStudent._id);

    // Send GET request using the first student's token
    const response = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${token}`);

    // Verify the response
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.length, 1);

    // Verify that the returned notification belongs to the logged-in student
    assert.equal(
        response.body.data[0].recipient.toString(),
        student._id.toString()
    );
});

// Test 2: Unauthenticated user cannot get notifications
test("GET /api/notifications - should reject requests without a token", async () => {
    // Send GET request without Authorization header
    const response = await request(app)
        .get("/api/notifications");

    // Verify authentication rejection
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
});

// Test 3: User can mark their notification as read
test("PATCH /api/notifications/:notificationId/read - should mark notification as read", async () => {
    // Create a notification for the logged-in student
    const notification = await createTestNotification(student._id);

    // Send PATCH request
    const response = await request(app)
        .patch(`/api/notifications/${notification._id}/read`)
        .set("Authorization", `Bearer ${token}`);

    // Verify successful update
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.isRead, true);

    // Verify the change in the database
    const updatedNotification = await Notification.findById(notification._id);

    assert.equal(updatedNotification.isRead, true);
});

// Test 4: User cannot mark another user's notification as read
test("PATCH /api/notifications/:notificationId/read - should reject another user's notification", async () => {
    // Create a notification for the second student
    const notification = await createTestNotification(anotherStudent._id);

    // First student tries to mark it as read
    const response = await request(app)
        .patch(`/api/notifications/${notification._id}/read`)
        .set("Authorization", `Bearer ${token}`);

    // Verify that access is rejected
    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);

    // Verify that the notification remains unread
    const unchangedNotification = await Notification.findById(notification._id);

    assert.equal(unchangedNotification.isRead, false);
});

// Test 5: User cannot mark a non-existing notification as read
test("PATCH /api/notifications/:notificationId/read - should return 404 for missing notification", async () => {
    // Generate a valid MongoDB ID that does not belong to a notification
    const missingId = new mongoose.Types.ObjectId();

    // Send PATCH request
    const response = await request(app)
        .patch(`/api/notifications/${missingId}/read`)
        .set("Authorization", `Bearer ${token}`);

    // Verify not-found response
    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
});

// Test 6: User can delete their notification
test("DELETE /api/notifications/:notificationId - should delete user's notification", async () => {
    // Create a notification for the logged-in student
    const notification = await createTestNotification(student._id);

    // Send DELETE request
    const response = await request(app)
        .delete(`/api/notifications/${notification._id}`)
        .set("Authorization", `Bearer ${token}`);

    // Verify successful deletion
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    // Verify that the notification no longer exists
    const deletedNotification = await Notification.findById(notification._id);

    assert.equal(deletedNotification, null);
});

// Test 7: User cannot delete another user's notification
test("DELETE /api/notifications/:notificationId - should reject deleting another user's notification", async () => {
    // Create a notification for the second student
    const notification = await createTestNotification(anotherStudent._id);

    // First student tries to delete it
    const response = await request(app)
        .delete(`/api/notifications/${notification._id}`)
        .set("Authorization", `Bearer ${token}`);

    // Verify access is rejected
    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);

    // Verify that the notification still exists
    const existingNotification = await Notification.findById(notification._id);

    assert.notEqual(existingNotification, null);
});

// Test 8: Unauthenticated user cannot delete a notification
test("DELETE /api/notifications/:notificationId - should reject requests without a token", async () => {
    // Create a notification
    const notification = await createTestNotification(student._id);

    // Send DELETE request without a token
    const response = await request(app)
        .delete(`/api/notifications/${notification._id}`);

    // Verify authentication rejection
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);

    // Verify that the notification was not deleted
    const existingNotification = await Notification.findById(notification._id);

    assert.notEqual(existingNotification, null);
});
