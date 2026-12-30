import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import createApp from "../app.js";
import generateToken from "../utils/generateToken.js";
import User from "../models/user.model.js";
import Team from "../models/team.model.js";
import Task from "../models/task.model.js";
import Submission from "../models/submission.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testSetup.js";

const app = createApp();
let sequence = 0;

before(async () => connectTestDB());
beforeEach(async () => {
    await clearTestDB();
    sequence += 1;
});
after(async () => disconnectTestDB());

const fixture = async () => {
    const student = await User.create({
        fullName: "Route Student",
        universityId: String(20261000000 + sequence),
        password: "Password123!",
        role: "student"
    });
    const supervisor = await User.create({
        fullName: "Route Supervisor",
        staffId: String(91000 + sequence),
        password: "Password123!",
        role: "supervisor"
    });
    const team = await Team.create({
        name: `Route Team ${sequence}`,
        leader: student._id,
        members: [student._id],
        supervisor: supervisor._id
    });
    const task = await Task.create({
        title: "Route task",
        team: team._id,
        assignedTo: student._id
    });
    const submission = await Submission.create({
        task: task._id,
        submittedBy: student._id,
        version: 1,
        file: {
            originalName: "work.pdf",
            storedName: "stored-work.pdf",
            path: "private/path/work.pdf",
            mimeType: "application/pdf",
            size: 10
        }
    });
    return {
        student,
        supervisor,
        task,
        submission,
        studentToken: generateToken(student),
        supervisorToken: generateToken(supervisor)
    };
};

test("GET /api/submissions returns the authenticated student's submissions", async () => {
    const data = await fixture();
    const response = await request(app)
        .get("/api/submissions")
        .set("Authorization", `Bearer ${data.studentToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.length, 1);
    assert.equal(response.body.data[0]._id, data.submission._id.toString());
});

test("GET /api/submissions/pending is supervisor-only and team-scoped", async () => {
    const data = await fixture();
    const supervisorResponse = await request(app)
        .get("/api/submissions/pending")
        .set("Authorization", `Bearer ${data.supervisorToken}`);
    const studentResponse = await request(app)
        .get("/api/submissions/pending")
        .set("Authorization", `Bearer ${data.studentToken}`);

    assert.equal(supervisorResponse.status, 200);
    assert.equal(supervisorResponse.body.data.length, 1);
    assert.equal(supervisorResponse.body.data[0].file.path, undefined);
    assert.equal(studentResponse.status, 403);
});

test("PATCH /api/submissions/:submissionId/review reviews through the protected route", async () => {
    const data = await fixture();
    const response = await request(app)
        .patch(`/api/submissions/${data.submission._id}/review`)
        .set("Authorization", `Bearer ${data.supervisorToken}`)
        .send({ status: "approved", feedback: "Accepted" });

    assert.equal(response.status, 200);
    assert.equal(response.body.submission.status, "approved");
    assert.equal(response.body.submission.reviewedBy, data.supervisor._id.toString());
});

test("review route rejects students and invalid statuses", async () => {
    const data = await fixture();
    const studentResponse = await request(app)
        .patch(`/api/submissions/${data.submission._id}/review`)
        .set("Authorization", `Bearer ${data.studentToken}`)
        .send({ status: "approved" });
    const invalidResponse = await request(app)
        .patch(`/api/submissions/${data.submission._id}/review`)
        .set("Authorization", `Bearer ${data.supervisorToken}`)
        .send({ status: "pending_review" });

    assert.equal(studentResponse.status, 403);
    assert.equal(invalidResponse.status, 400);
});
