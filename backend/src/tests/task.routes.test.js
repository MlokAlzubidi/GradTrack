
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";

import createApp from "../app.js";
import User from "../models/user.model.js";
import Team from "../models/team.model.js";
import Task from "../models/task.model.js";
import generateToken from "../utils/generateToken.js";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

const app = createApp();

let leader;
let member;
let anotherStudent;

let leaderToken;
let memberToken;
let anotherToken;

let team;

let universityIdCounter = 20000000000;

const createUser = async () => {
    universityIdCounter++;

    return User.create({
        fullName: "Test Student",
        universityId: String(universityIdCounter),
        password: "Password123",
        role: "student"
    });
};

const createTestTeam = async () => {
    return Team.create({
        name: "Test Team",
        leader: leader._id,
        members: [leader._id, member._id]
    });
};

const createTestTask = async (assignedTo = member._id) => {
    return Task.create({
        title: "Test Task",
        description: "Task description",
        team: team._id,
        assignedTo
    });
};

before(async () => {
    await connectTestDB();
});

beforeEach(async () => {
    await clearTestDB();

    leader = await createUser();
    member = await createUser();
    anotherStudent = await createUser();

    leaderToken = generateToken(leader);
    memberToken = generateToken(member);
    anotherToken = generateToken(anotherStudent);

    team = await createTestTeam();
});

after(async () => {
    await disconnectTestDB();
});

// Test 1: Create task
test("POST /api/tasks - leader should create a task", async () => {
    const response = await request(app)
        .post("/api/tasks")
        .set("Authorization", `Bearer ${leaderToken}`)
        .send({
            title: "New Task",
            description: "Task description",
            team: team._id.toString(),
            assignedTo: member._id.toString()
        });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.title, "New Task");

    const savedTask = await Task.findById(response.body.data._id);
    assert.ok(savedTask);
});

// Test 2: Unauthenticated user cannot create task
test("POST /api/tasks - should reject requests without token", async () => {
    const response = await request(app)
        .post("/api/tasks")
        .send({
            title: "New Task",
            team: team._id.toString(),
            assignedTo: member._id.toString()
        });

    assert.equal(response.status, 401);
});

// Test 3: Invalid task data
test("POST /api/tasks - should reject invalid data", async () => {
    const response = await request(app)
        .post("/api/tasks")
        .set("Authorization", `Bearer ${leaderToken}`)
        .send({
            title: "AB",
            team: "invalid-id",
            assignedTo: member._id.toString()
        });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
});

// Test 4: Get current user's tasks
test("GET /api/tasks - should return only assigned tasks", async () => {
    await createTestTask(member._id);
    await createTestTask(leader._id);

    const response = await request(app)
        .get("/api/tasks")
        .set("Authorization", `Bearer ${memberToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.length, 1);
    assert.equal(
        response.body.data[0].assignedTo.toString(),
        member._id.toString()
    );
});

// Test 5: Get team tasks as leader
test("GET /api/tasks/team/:teamId - leader should get team tasks", async () => {
    await createTestTask();

    const response = await request(app)
        .get(`/api/tasks/team/${team._id}`)
        .set("Authorization", `Bearer ${leaderToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.length, 1);
});

// Test 6: Non-leader cannot get team tasks
test("GET /api/tasks/team/:teamId - should reject non-leader", async () => {
    const response = await request(app)
        .get(`/api/tasks/team/${team._id}`)
        .set("Authorization", `Bearer ${memberToken}`);

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
});

// Test 7: Update task details
test("PATCH /api/tasks/:taskId - leader should update task details", async () => {
    const task = await createTestTask();

    const response = await request(app)
        .patch(`/api/tasks/${task._id}`)
        .set("Authorization", `Bearer ${leaderToken}`)
        .send({
            title: "Updated Task"
        });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.title, "Updated Task");
});

// Test 8: Non-leader cannot update task details
test("PATCH /api/tasks/:taskId - should reject non-leader", async () => {
    const task = await createTestTask();

    const response = await request(app)
        .patch(`/api/tasks/${task._id}`)
        .set("Authorization", `Bearer ${memberToken}`)
        .send({
            title: "Updated Task"
        });

    assert.equal(response.status, 403);
});

// Test 9: Open assigned task
test("PATCH /api/tasks/:taskId/open - should change status to in_progress", async () => {
    const task = await createTestTask();

    const response = await request(app)
        .patch(`/api/tasks/${task._id}/open`)
        .set("Authorization", `Bearer ${memberToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.message, "Task opened successfully");
    assert.equal(response.body.task.status, "in_progress");

    const updatedTask = await Task.findById(task._id);
    assert.equal(updatedTask.status, "in_progress");
});

// Test 10: Another user cannot open the task
test("PATCH /api/tasks/:taskId/open - should reject unassigned user", async () => {
    const task = await createTestTask();

    const response = await request(app)
        .patch(`/api/tasks/${task._id}/open`)
        .set("Authorization", `Bearer ${anotherToken}`);

    assert.equal(response.status, 403);

    const unchangedTask = await Task.findById(task._id);
    assert.equal(unchangedTask.status, "open");
});

// Test 11: Delete task
test("DELETE /api/tasks/:taskId - leader should delete task", async () => {
    const task = await createTestTask();

    const response = await request(app)
        .delete(`/api/tasks/${task._id}`)
        .set("Authorization", `Bearer ${leaderToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    const deletedTask = await Task.findById(task._id);
    assert.equal(deletedTask, null);
});

// Test 12: Non-leader cannot delete task
test("DELETE /api/tasks/:taskId - should reject non-leader", async () => {
    const task = await createTestTask();

    const response = await request(app)
        .delete(`/api/tasks/${task._id}`)
        .set("Authorization", `Bearer ${memberToken}`);

    assert.equal(response.status, 403);

    const existingTask = await Task.findById(task._id);
    assert.ok(existingTask);
});

// Test 13: Missing task
test("PATCH /api/tasks/:taskId/open - should return 404 for missing task", async () => {
    const missingId = new mongoose.Types.ObjectId();

    const response = await request(app)
        .patch(`/api/tasks/${missingId}/open`)
        .set("Authorization", `Bearer ${memberToken}`);

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
});
