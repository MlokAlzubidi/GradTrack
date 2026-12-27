import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { writeFile, unlink } from "node:fs/promises";
import path from "node:path";

import createApp from "../app.js";
import generateToken from "../utils/generateToken.js";
import User from "../models/user.model.js";
import Team from "../models/team.model.js";
import Task from "../models/task.model.js";
import Submission from "../models/submission.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testSetup.js";

const app = createApp();
const files = [];
let sequence = 0;

before(async () => connectTestDB());
beforeEach(async () => { await clearTestDB(); sequence += 1; });
after(async () => {
    await Promise.all(files.splice(0).map(async (file) => {
        try { await unlink(file); } catch (error) { if (error.code !== "ENOENT") throw error; }
    }));
    await disconnectTestDB();
});

const fixture = async () => {
    const student = await User.create({ fullName: "Download Student", universityId: String(20262000000 + sequence), password: "Password123!", role: "student" });
    const otherStudent = await User.create({ fullName: "Other Student", universityId: String(20263000000 + sequence), password: "Password123!", role: "student" });
    const supervisor = await User.create({ fullName: "Download Supervisor", staffId: String(92000 + sequence), password: "Password123!", role: "supervisor" });
    const otherSupervisor = await User.create({ fullName: "Other Supervisor", staffId: String(93000 + sequence), password: "Password123!", role: "supervisor" });
    const team = await Team.create({ name: `Download Team ${sequence}`, leader: student._id, members: [student._id], supervisor: supervisor._id });
    const otherTeam = await Team.create({ name: `Other Download Team ${sequence}`, leader: otherStudent._id, members: [otherStudent._id], supervisor: otherSupervisor._id });
    const task = await Task.create({ title: "Download task", team: team._id, assignedTo: student._id });
    const otherTask = await Task.create({ title: "Other download task", team: otherTeam._id, assignedTo: otherStudent._id });
    const filePath = path.resolve("uploads/submissions", `download-${sequence}.pdf`);
    await writeFile(filePath, "%PDF-1.4 test");
    files.push(filePath);
    const submission = await Submission.create({
        task: task._id,
        submittedBy: student._id,
        version: 1,
        file: { originalName: "original-report.pdf", storedName: path.basename(filePath), path: filePath, mimeType: "application/pdf", size: 14 }
    });
    return { student, otherStudent, supervisor, otherSupervisor, task, otherTask, submission };
};

test("owner and assigned supervisor can download the original file name", async () => {
    const data = await fixture();
    const owner = await request(app).get(`/api/submissions/${data.submission._id}/file`).set("Authorization", `Bearer ${generateToken(data.student)}`);
    const supervisor = await request(app).get(`/api/submissions/${data.submission._id}/file`).set("Authorization", `Bearer ${generateToken(data.supervisor)}`);
    assert.equal(owner.status, 200);
    assert.match(owner.headers["content-disposition"], /original-report\.pdf/);
    assert.equal(supervisor.status, 200);
});

test("unrelated users and supervisors cannot download a submission", async () => {
    const data = await fixture();
    const otherStudent = await request(app).get(`/api/submissions/${data.submission._id}/file`).set("Authorization", `Bearer ${generateToken(data.otherStudent)}`);
    const otherSupervisor = await request(app).get(`/api/submissions/${data.submission._id}/file`).set("Authorization", `Bearer ${generateToken(data.otherSupervisor)}`);
    assert.equal(otherStudent.status, 403);
    assert.equal(otherSupervisor.status, 403);
});

test("missing submissions and missing files return safe errors", async () => {
    const data = await fixture();
    const missing = await request(app).get(`/api/submissions/507f1f77bcf86cd799439011/file`).set("Authorization", `Bearer ${generateToken(data.student)}`);
    assert.equal(missing.status, 404);
    await Submission.updateOne({ _id: data.submission._id }, { $set: { "file.storedName": "missing.pdf" } });
    const missingFile = await request(app).get(`/api/submissions/${data.submission._id}/file`).set("Authorization", `Bearer ${generateToken(data.student)}`);
    assert.equal(missingFile.status, 404);
    await Submission.updateOne({ _id: data.submission._id }, { $set: { "file.storedName": "..\\outside.pdf" } });
    const traversal = await request(app).get(`/api/submissions/${data.submission._id}/file`).set("Authorization", `Bearer ${generateToken(data.student)}`);
    assert.equal(traversal.status, 400);
});
