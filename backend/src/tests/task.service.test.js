
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import {
    createTaskService
} from "../services/task.service.js";

import Task from "../models/task.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";
import Submission from "../models/submission.model.js";
import { writeFile, unlink } from "node:fs/promises";
import path from "node:path";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

// Connect to test database
before(async () => {
    await connectTestDB();
});

// Clear database before each test
beforeEach(async () => {
    await clearTestDB();
});

// Disconnect after all tests
after(async () => {
    await disconnectTestDB();
});

// Create service using real models
const service = createTaskService({
    TaskModel: Task,
    TeamModel: Team,
    UserModel: User
});

// Helper: Create a student
const createUser = async (universityId) => {
    return await User.create({
        fullName: `Student ${universityId}`,
        universityId,
        password: "Password123",
        role: "student"
    });
};

// Helper: Create a team
const createTeam = async (leader, members = []) => {
    return await Team.create({
        name: "Test Team",
        leader: leader._id,
        members: [leader._id, ...members.map(member => member._id)],
        status: "active"
    });
};

// Helper: Create task data
const createTaskData = (teamId, assignedTo) => ({
    title: "Database Design",
    description: "Complete ERD",
    team: teamId,
    assignedTo
});

// Test 1: Team leader can create a task
test("should allow team leader to create a task", async () => {
    const leader = await createUser("12345678901");
    const member = await createUser("12345678902");

    const team = await createTeam(leader, [member]);

    const taskData = createTaskData(team._id, member._id);

    const result = await service.createTask(
        taskData,
        leader._id.toString()
    );

    assert.ok(result._id);
    assert.equal(result.title, "Database Design");
    assert.equal(result.status, "open");

    const savedTask = await Task.findById(result._id);

    assert.ok(savedTask);
});

// Test 2: Non-leader cannot create a task
test("should reject task creation by a non-leader", async () => {
    const leader = await createUser("12345678903");
    const member = await createUser("12345678904");

    const team = await createTeam(leader, [member]);

    const taskData = createTaskData(team._id, member._id);

    await assert.rejects(
        service.createTask(taskData, member._id.toString()),
        { message: "Only the team leader can create tasks" }
    );

    assert.equal(await Task.countDocuments(), 0);
});

// Test 3: Reject task creation when team does not exist
test("should reject task creation when team does not exist", async () => {
    const leader = await createUser("12345678905");
    const member = await createUser("12345678906");

    const taskData = createTaskData(
        new mongoose.Types.ObjectId(),
        member._id
    );

    await assert.rejects(
        service.createTask(taskData, leader._id.toString()),
        { message: "Team not found" }
    );

    assert.equal(await Task.countDocuments(), 0);
});

// Test 4: Reject task when assigned user does not exist
test("should reject task when assigned user does not exist", async () => {
    const leader = await createUser("12345678907");
    const team = await createTeam(leader);

    const taskData = createTaskData(
        team._id,
        new mongoose.Types.ObjectId()
    );

    await assert.rejects(
        service.createTask(taskData, leader._id.toString()),
        { message: "User not found" }
    );

    assert.equal(await Task.countDocuments(), 0);
});

// Test 5: Reject assigning task to a user outside the team
test("should reject assigning task to a user outside the team", async () => {
    const leader = await createUser("12345678908");
    const outsideUser = await createUser("12345678909");

    const team = await createTeam(leader);

    const taskData = createTaskData(team._id, outsideUser._id);

    await assert.rejects(
        service.createTask(taskData, leader._id.toString()),
        { message: "Assigned user is not a member of this team" }
    );

    assert.equal(await Task.countDocuments(), 0);
});

// Test 6: User can only see their own assigned tasks
test("should return only tasks assigned to the authenticated user", async () => {
    const leader = await createUser("12345678910");
    const firstMember = await createUser("12345678911");
    const secondMember = await createUser("12345678912");

    const team = await createTeam(leader, [
        firstMember,
        secondMember
    ]);

    await service.createTask(
        createTaskData(team._id, firstMember._id),
        leader._id.toString()
    );

    await service.createTask(
        createTaskData(team._id, secondMember._id),
        leader._id.toString()
    );

    const tasks = await service.getUserTasks(
        firstMember._id.toString()
    );

    assert.equal(tasks.length, 1);

    assert.equal(
        tasks[0].assignedTo.toString(),
        firstMember._id.toString()
    );
});

// Test 7: Team leader can view team tasks
test("should allow team leader to view team tasks", async () => {
    const leader = await createUser("12345678913");
    const member = await createUser("12345678914");

    const team = await createTeam(leader, [member]);

    await service.createTask(
        createTaskData(team._id, member._id),
        leader._id.toString()
    );

    const tasks = await service.getTeamTasks(
        team._id.toString(),
        leader._id.toString()
    );

    assert.equal(tasks.length, 1);
});

// Test 8: Non-leader cannot view team tasks
test("should reject team task access by a non-leader", async () => {
    const leader = await createUser("12345678915");
    const member = await createUser("12345678916");

    const team = await createTeam(leader, [member]);

    await assert.rejects(
        service.getTeamTasks(
            team._id.toString(),
            member._id.toString()
        ),
        { message: "Only the team leader can view team tasks" }
    );
});

// Test 9: Team leader can update task details
test("should allow team leader to update task details", async () => {
    const leader = await createUser("12345678917");
    const member = await createUser("12345678918");

    const team = await createTeam(leader, [member]);

    const task = await service.createTask(
        createTaskData(team._id, member._id),
        leader._id.toString()
    );

    const updatedTask = await service.updateTask(
        task._id,
        { title: "Updated Database Design" },
        leader._id.toString()
    );

    assert.equal(updatedTask.title, "Updated Database Design");
});

// Test 10: Non-leader cannot update task details
test("should reject task update by a non-leader", async () => {
    const leader = await createUser("12345678919");
    const member = await createUser("12345678920");

    const team = await createTeam(leader, [member]);

    const task = await service.createTask(
        createTaskData(team._id, member._id),
        leader._id.toString()
    );

    await assert.rejects(
        service.updateTask(
            task._id,
            { title: "Unauthorized Update" },
            member._id.toString()
        ),
        { message: "Only the team leader can update tasks" }
    );
});

// Test 13: Team leader can delete a task
test("should allow team leader to delete a task", async () => {
    const leader = await createUser("12345678925");
    const member = await createUser("12345678926");

    const team = await createTeam(leader, [member]);

    const task = await service.createTask(
        createTaskData(team._id, member._id),
        leader._id.toString()
    );

    const result = await service.deleteTask(
        task._id,
        leader._id.toString()
    );

    assert.ok(result);

    const deletedTask = await Task.findById(task._id);

    assert.equal(deletedTask, null);
});

// Test 14: Non-leader cannot delete a task
test("should reject task deletion by a non-leader", async () => {
    const leader = await createUser("12345678927");
    const member = await createUser("12345678928");

    const team = await createTeam(leader, [member]);

    const task = await service.createTask(
        createTaskData(team._id, member._id),
        leader._id.toString()
    );

    await assert.rejects(
        service.deleteTask(
            task._id,
            member._id.toString()
        ),
        { message: "Only the team leader can delete tasks" }
    );

    assert.ok(await Task.findById(task._id));
});

test("should delete all task submissions and their uploaded files", async () => {
    const leader = await createUser("12345678929");
    const member = await createUser("12345678930");
    const team = await createTeam(leader, [member]);
    const task = await service.createTask(createTaskData(team._id, member._id), leader._id.toString());
    const files = [];

    for (const name of ["one.pdf", "two.pdf"]) {
        const filePath = path.resolve("uploads/submissions", `delete-${Date.now()}-${name}`);
        await writeFile(filePath, "test");
        files.push(filePath);
        await Submission.create({
            task: task._id,
            submittedBy: member._id,
            version: files.length,
            file: { originalName: name, storedName: path.basename(filePath), path: filePath, mimeType: "application/pdf", size: 4 }
        });
    }

    await service.deleteTask(task._id, leader._id.toString());
    assert.equal(await Submission.countDocuments({ task: task._id }), 0);
    for (const filePath of files) {
        await assert.rejects(() => unlink(filePath), { code: "ENOENT" });
    }
});

// The assigned member gets a notification; a self-assigned leader does not
test("should notify the assigned member when a task is created", async () => {
    const leader = await createUser("12345678911");
    const member = await createUser("12345678912");
    const team = await createTeam(leader, [member]);

    const sent = [];
    const notifyingService = createTaskService({
        TaskModel: Task,
        TeamModel: Team,
        UserModel: User,
        notificationService: async (data) => sent.push(data)
    });

    const task = await notifyingService.createTask(createTaskData(team._id, member._id), leader._id);
    await notifyingService.createTask(createTaskData(team._id, leader._id), leader._id);

    assert.equal(sent.length, 1);
    assert.equal(String(sent[0].recipient), String(member._id));
    assert.equal(sent[0].type, "task_assigned");
    assert.equal(String(sent[0].relatedEntity.id), String(task._id));
});

// The leader can give a task to another member; it leaves the first member's list
test("should let the team leader give a task to another member", async () => {
    const leader = await createUser("12345678941");
    const first = await createUser("12345678942");
    const second = await createUser("12345678943");
    const team = await createTeam(leader, [first, second]);

    const sent = [];
    const notifyingService = createTaskService({
        TaskModel: Task,
        TeamModel: Team,
        UserModel: User,
        notificationService: async (data) => sent.push(data)
    });

    const task = await notifyingService.createTask(createTaskData(team._id, first._id), leader._id.toString());
    await notifyingService.openTask(task._id, first._id.toString());
    sent.length = 0;

    const moved = await notifyingService.updateTask(
        task._id,
        { assignedTo: second._id.toString() },
        leader._id.toString()
    );

    assert.equal(String(moved.assignedTo), String(second._id));
    assert.equal(moved.status, "open");
    assert.equal((await notifyingService.getUserTasks(first._id.toString())).length, 0);
    assert.equal((await notifyingService.getUserTasks(second._id.toString())).length, 1);

    const toSecond = sent.find((n) => String(n.recipient) === String(second._id));
    const toFirst = sent.find((n) => String(n.recipient) === String(first._id));
    assert.equal(toSecond.type, "task_assigned");
    assert.equal(toFirst.title, "Task reassigned");
});

test("should reject giving a task to someone outside the team", async () => {
    const leader = await createUser("12345678944");
    const member = await createUser("12345678945");
    const outsider = await createUser("12345678946");
    const team = await createTeam(leader, [member]);
    const task = await service.createTask(createTaskData(team._id, member._id), leader._id.toString());

    await assert.rejects(
        service.updateTask(task._id, { assignedTo: outsider._id.toString() }, leader._id.toString()),
        { message: "Assigned user is not a member of this team" }
    );
    assert.equal(String((await Task.findById(task._id)).assignedTo), String(member._id));
});

test("should keep a submitted task with the student who submitted it", async () => {
    const leader = await createUser("12345678947");
    const member = await createUser("12345678948");
    const other = await createUser("12345678949");
    const team = await createTeam(leader, [member, other]);
    const task = await service.createTask(createTaskData(team._id, member._id), leader._id.toString());

    await Submission.create({
        task: task._id,
        submittedBy: member._id,
        version: 1,
        file: { originalName: "erd.pdf", storedName: "erd.pdf", path: "uploads/submissions/erd.pdf", mimeType: "application/pdf", size: 4 }
    });

    await assert.rejects(
        service.updateTask(task._id, { assignedTo: other._id.toString() }, leader._id.toString()),
        { statusCode: 409 }
    );
});

test("should not reset the task when the assignee stays the same", async () => {
    const leader = await createUser("12345678950");
    const member = await createUser("12345678951");
    const team = await createTeam(leader, [member]);
    const task = await service.createTask(createTaskData(team._id, member._id), leader._id.toString());
    await service.openTask(task._id, member._id.toString());

    const updated = await service.updateTask(
        task._id,
        { title: "Renamed task", assignedTo: member._id.toString() },
        leader._id.toString()
    );

    assert.equal(updated.title, "Renamed task");
    assert.equal(updated.status, "in_progress");
});
