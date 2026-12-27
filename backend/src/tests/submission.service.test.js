import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { createSubmissionService } from "../services/submission.service.js";
import Submission from "../models/submission.model.js";
import Task from "../models/task.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";
import { reviewSubmissionSchema } from "../validators/submission.validator.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testSetup.js";

let id = 0;
let userSequence = 0;
const createdFiles = [];
const notifications = [];

const service = createSubmissionService({
    SubmissionModel: Submission,
    TaskModel: Task,
    TeamModel: Team,
    notificationService: async (data) => notifications.push(data)
});

before(async () => connectTestDB());
beforeEach(async () => {
    await clearTestDB();
    notifications.length = 0;
    id += 1;
});
after(async () => {
    await Promise.all(createdFiles.splice(0).map(async (file) => {
        try { await unlink(file); } catch (error) {
            if (error.code !== "ENOENT") throw error;
        }
    }));
    await disconnectTestDB();
});

const createStudent = async (suffix = "student") => User.create({
    fullName: `Student ${suffix}`,
    universityId: String(20260000000 + (++userSequence)).padStart(11, "0"),
    password: "Password123!",
    role: "student"
});

const createSupervisor = async (suffix = "supervisor") => User.create({
    fullName: `Supervisor ${suffix}`,
    staffId: String(90000 + (++userSequence)).slice(-5),
    password: "Password123!",
    role: "supervisor"
});

const createFixture = async ({ withSupervisor = true } = {}) => {
    const student = await createStudent("one");
    const otherStudent = await createStudent("two");
    const otherTeamStudent = await createStudent("three");
    const supervisor = withSupervisor ? await createSupervisor("one") : null;
    const otherSupervisor = withSupervisor ? await createSupervisor("two") : null;
    const team = await Team.create({
        name: `Team ${id}`,
        leader: student._id,
        members: [student._id, otherStudent._id],
        supervisor: supervisor?._id
    });
    const otherTeam = await Team.create({
        name: `Other Team ${id}`,
        leader: otherTeamStudent._id,
        members: [otherTeamStudent._id],
        supervisor: otherSupervisor?._id
    });
    const task = await Task.create({
        title: "Submission task",
        team: team._id,
        assignedTo: student._id,
        dueDate: new Date(Date.now() + 60_000)
    });
    const otherTask = await Task.create({
        title: "Other submission task",
        team: otherTeam._id,
        assignedTo: otherTeamStudent._id
    });
    return { student, otherStudent, otherTeamStudent, supervisor, otherSupervisor, team, otherTeam, task, otherTask };
};

const fileFor = async (name = "submission.pdf") => {
    const filePath = path.resolve("uploads/submissions", `test-${Date.now()}-${Math.random()}-${name}`);
    await writeFile(filePath, "test file");
    createdFiles.push(filePath);
    return {
        originalname: name,
        filename: path.basename(filePath),
        path: filePath,
        mimetype: "application/pdf",
        size: 9
    };
};

test("creates version 1, completes the task, and notifies the assigned supervisor", async () => {
    const { student, task, supervisor } = await createFixture();
    const submission = await service.createSubmission(task._id, student._id, await fileFor());

    assert.equal(submission.version, 1);
    assert.equal(submission.status, "pending_review");
    assert.equal(submission.isLate, false);
    assert.equal((await Task.findById(task._id)).status, "completed");
    assert.equal(notifications[0].recipient.toString(), supervisor._id.toString());
    assert.equal(notifications[0].type, "submission_uploaded");
});

test("rejects a submission for a task assigned to another student", async () => {
    const { otherStudent, task } = await createFixture();
    await assert.rejects(
        service.createSubmission(task._id, otherStudent._id, await fileFor()),
        { message: "You are not assigned to this task" }
    );
    assert.equal(await Submission.countDocuments(), 0);
});

test("returns only the student's versions and supports task filtering", async () => {
    const { student, otherStudent, task } = await createFixture();
    const first = await service.createSubmission(task._id, student._id, await fileFor("one.pdf"));
    await service.reviewSubmission(first._id, (await Team.findById(task.team)).supervisor, { status: "revision_requested" });
    await service.createSubmission(task._id, student._id, await fileFor("two.pdf"));
    await Submission.create({
        task: task._id,
        submittedBy: otherStudent._id,
        version: 99,
        file: { originalName: "other.pdf", storedName: "other", path: "other", mimeType: "application/pdf", size: 1 }
    });

    const submissions = await service.getStudentSubmissions(student._id, task._id);
    assert.deepEqual(submissions.map((item) => item.version), [1, 2]);
    assert.equal(submissions[0].task.title, "Submission task");
});

test("lists only pending submissions for teams assigned to the supervisor", async () => {
    const fixture = await createFixture();
    await service.createSubmission(fixture.task._id, fixture.student._id, await fileFor());
    await Submission.create({
        task: fixture.otherTask._id,
        submittedBy: fixture.otherTeamStudent._id,
        version: 1,
        file: { originalName: "other.pdf", storedName: "other", path: "private/path", mimeType: "application/pdf", size: 1 }
    });

    const pending = await service.getPendingSubmissions(fixture.supervisor._id);
    assert.equal(pending.length, 1);
    assert.equal(pending[0].task._id.toString(), fixture.task._id.toString());
    assert.equal(pending[0].submittedBy._id.toString(), fixture.student._id.toString());
    assert.equal(pending[0].file.path, undefined);
});

test("approves a submission and stores review metadata", async () => {
    const { student, task, supervisor } = await createFixture();
    const submission = await service.createSubmission(task._id, student._id, await fileFor());
    const reviewed = await service.reviewSubmission(submission._id, supervisor._id, {
        status: "approved",
        feedback: "Looks good"
    });

    assert.equal(reviewed.status, "approved");
    assert.equal(reviewed.feedback, "Looks good");
    assert.equal(reviewed.reviewedBy.toString(), supervisor._id.toString());
    assert.ok(reviewed.reviewedAt);
    assert.equal(notifications.at(-1).type, "submission_reviewed");
});

test("requests a revision and prevents unrelated supervisors from reviewing", async () => {
    const { student, task, supervisor, otherSupervisor } = await createFixture();
    const submission = await service.createSubmission(task._id, student._id, await fileFor());

    await assert.rejects(
        service.reviewSubmission(submission._id, otherSupervisor._id, { status: "approved" }),
        { message: "You are not authorized to review submissions for this team" }
    );

    const reviewed = await service.reviewSubmission(submission._id, supervisor._id, {
        status: "revision_requested",
        feedback: "Please correct the references"
    });
    assert.equal(reviewed.status, "revision_requested");
    assert.equal((await Task.findById(task._id)).status, "in_progress");
    assert.equal(notifications.at(-1).type, "submission_revision_requested");
});

test("preserves version 1 and creates version 2 after a revision request", async () => {
    const { student, task, supervisor } = await createFixture();
    const first = await service.createSubmission(task._id, student._id, await fileFor("first.pdf"));

    await assert.rejects(
        service.createSubmission(task._id, student._id, await fileFor("blocked.pdf")),
        { message: "Your submission is still pending review" }
    );

    await service.reviewSubmission(first._id, supervisor._id, { status: "revision_requested" });
    const second = await service.createSubmission(task._id, student._id, await fileFor("second.pdf"));
    const versions = await Submission.find({ task: task._id }).sort({ version: 1 });

    assert.equal(second.version, 2);
    assert.equal(second.status, "pending_review");
    assert.equal(versions.length, 2);
    assert.equal(versions[0].version, 1);
    assert.equal(versions[0].status, "revision_requested");
    assert.equal(versions[0].file.originalName, "first.pdf");
    assert.equal((await Task.findById(task._id)).status, "completed");
});

test("rejects invalid review states, statuses, and non-supervisor reviewers", async () => {
    const { student, task, supervisor } = await createFixture();
    const submission = await service.createSubmission(task._id, student._id, await fileFor());

    assert.equal(reviewSubmissionSchema.safeParse({ status: "pending_review" }).success, false);
    await assert.rejects(
        service.reviewSubmission(submission._id, supervisor._id, { status: "pending_review" }),
        { message: "Invalid submission review status" }
    );
    await assert.rejects(
        service.reviewSubmission(submission._id, student._id, { status: "approved" }, "student"),
        { message: "Only supervisors can review submissions" }
    );

    await service.reviewSubmission(submission._id, supervisor._id, { status: "approved" });
    await assert.rejects(
        service.reviewSubmission(submission._id, supervisor._id, { status: "approved" }),
        { message: "Only pending submissions can be reviewed" }
    );
});
