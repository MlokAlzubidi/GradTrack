
import { before, beforeEach, after, test } from "node:test";
import assert from "node:assert/strict";

import {
    createTaskController,
    getUserTasksController,
    getTeamTasksController,
    updateTaskController,
    openTaskController,
    deleteTaskController
} from "../controllers/task.controller.js";

import User from "../models/user.model.js";
import Team from "../models/team.model.js";
import Task from "../models/task.model.js";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

let universityIdCounter = 10000000000;

const createUser = async (role = "student") => {
    universityIdCounter++;

    return User.create({
        fullName: `Test ${role}`,
        universityId: String(universityIdCounter),
        password: "Password123!",
        role
    });
};

const createTeam = async (leader, member) => {
    return Team.create({
        name: "Test Team",
        leader: leader._id,
        members: [leader._id, member._id]
    });
};

const createTask = async (team, assignedTo) => {
    return Task.create({
        title: "Test Task",
        description: "Task description",
        team: team._id,
        assignedTo: assignedTo._id
    });
};

const mockResponse = () => {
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

before(async () => {
    await connectTestDB();
});

beforeEach(async () => {
    await clearTestDB();
});

after(async () => {
    await disconnectTestDB();
});

// CREATE TASK
test("createTaskController should create a task and return 201", async () => {
    const leader = await createUser();
    const member = await createUser();
    const team = await createTeam(leader, member);

    const req = {
        body: {
            title: "New Task",
            description: "Task description",
            team: team._id.toString(),
            assignedTo: member._id.toString()
        },
        user: {
            userId: leader._id.toString()
        }
    };

    const res = mockResponse();
    let nextError = null;

    await createTaskController(req, res, (error) => {
        nextError = error;
    });

    assert.equal(nextError, null);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, "Task created successfully");
    assert.equal(res.body.data.title, "New Task");
    assert.equal(res.body.data.assignedTo.toString(), member._id.toString());
});

// GET USER TASKS
test("getUserTasksController should return only the authenticated user's tasks", async () => {
    const leader = await createUser();
    const member1 = await createUser();
    const member2 = await createUser();
    const team = await createTeam(leader, member1);

    await createTask(team, member1);
    await createTask(team, member2);

    const req = {
        user: {
            userId: member1._id.toString()
        }
    };

    const res = mockResponse();

    await getUserTasksController(req, res, (error) => {
        throw error;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 1);
    assert.equal(
        res.body.data[0].assignedTo.toString(),
        member1._id.toString()
    );
});

// GET TEAM TASKS
test("getTeamTasksController should return team tasks to the leader", async () => {
    const leader = await createUser();
    const member = await createUser();
    const team = await createTeam(leader, member);

    await createTask(team, member);

    const req = {
        params: {
            teamId: team._id.toString()
        },
        user: {
            userId: leader._id.toString()
        }
    };

    const res = mockResponse();

    await getTeamTasksController(req, res, (error) => {
        throw error;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.length, 1);
});

// UPDATE TASK DETAILS
test("updateTaskController should update task details and return 200", async () => {
    const leader = await createUser();
    const member = await createUser();
    const team = await createTeam(leader, member);
    const task = await createTask(team, member);

    const req = {
        params: {
            taskId: task._id.toString()
        },
        body: {
            title: "Updated Task"
        },
        user: {
            userId: leader._id.toString()
        }
    };

    const res = mockResponse();

    await updateTaskController(req, res, (error) => {
        throw error;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.title, "Updated Task");
});

// OPEN TASK
test("openTaskController should open the assigned task and return 200", async () => {
    const leader = await createUser();
    const member = await createUser();
    const team = await createTeam(leader, member);
    const task = await createTask(team, member);

    const req = {
        params: {
            taskId: task._id.toString()
        },
        user: {
            userId: member._id.toString()
        }
    };

    const res = mockResponse();

    await openTaskController(req, res, (error) => {
        throw error;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.message, "Task opened successfully");
    assert.equal(res.body.task.status, "in_progress");

    const updatedTask = await Task.findById(task._id);
    assert.equal(updatedTask.status, "in_progress");
});

// DELETE TASK
test("deleteTaskController should delete a task and return 200", async () => {
    const leader = await createUser();
    const member = await createUser();
    const team = await createTeam(leader, member);
    const task = await createTask(team, member);

    const req = {
        params: {
            taskId: task._id.toString()
        },
        user: {
            userId: leader._id.toString()
        }
    };

    const res = mockResponse();

    await deleteTaskController(req, res, (error) => {
        throw error;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, "Task deleted successfully");

    const deletedTask = await Task.findById(task._id);
    assert.equal(deletedTask, null);
});

// ERROR HANDLING
test("createTaskController should pass service errors to next", async () => {
    const leader = await createUser();

    const req = {
        body: {
            title: "New Task",
            description: "Task description",
            team: "507f1f77bcf86cd799439011",
            assignedTo: "507f1f77bcf86cd799439012"
        },
        user: {
            userId: leader._id.toString()
        }
    };

    const res = mockResponse();
    let nextError = null;

    await createTaskController(req, res, (error) => {
        nextError = error;
    });

    assert.ok(nextError);
    assert.equal(nextError.message, "Team not found");
});

test("getTeamTasksController should pass errors to next", async () => {
    const req = {
        params: { teamId: "507f1f77bcf86cd799439011" },
        user: { userId: "507f1f77bcf86cd799439012" }
    };

    const res = mockResponse();
    let nextError = null;

    await getTeamTasksController(req, res, (error) => {
        nextError = error;
    });

    assert.ok(nextError);
    assert.equal(nextError.message, "Team not found");
});

test("updateTaskController should pass errors to next when task is missing", async () => {
    const req = {
        params: { taskId: "507f1f77bcf86cd799439011" },
        body: { title: "Updated Task" },
        user: { userId: "507f1f77bcf86cd799439012" }
    };

    const res = mockResponse();
    let nextError = null;

    await updateTaskController(req, res, (error) => {
        nextError = error;
    });

    assert.ok(nextError);
    assert.equal(nextError.message, "Task not found");
});

test("openTaskController should pass errors to next when task is missing", async () => {
    const req = {
        params: { taskId: "507f1f77bcf86cd799439011" },
        user: { userId: "507f1f77bcf86cd799439012" }
    };

    const res = mockResponse();
    let nextError = null;

    await openTaskController(req, res, (error) => {
        nextError = error;
    });

    assert.ok(nextError);
    assert.equal(nextError.message, "Task not found");
});

test("deleteTaskController should pass errors to next when task is missing", async () => {
    const req = {
        params: { taskId: "507f1f77bcf86cd799439011" },
        user: { userId: "507f1f77bcf86cd799439012" }
    };

    const res = mockResponse();
    let nextError = null;

    await deleteTaskController(req, res, (error) => {
        nextError = error;
    });

    assert.ok(nextError);
    assert.equal(nextError.message, "Task not found");
});
