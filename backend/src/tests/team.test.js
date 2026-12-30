
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import createApp from "../app.js";

import {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
} from "./testSetup.js";

import User from "../models/user.model.js";
import Team from "../models/team.model.js";
import Invitation from "../models/invitation.model.js";
import generateToken from "../utils/generateToken.js";

const app = createApp();

let server;
let baseURL;

before(async () => {
    await connectTestDB();
    await Promise.all([Team.syncIndexes(), Invitation.syncIndexes()]);

    server = app.listen(0);

    const address = server.address();
    baseURL = `http://127.0.0.1:${address.port}`;
});

beforeEach(async () => {
    await clearTestDB();
});

after(async () => {
    try {
        if (server) {
            await new Promise((resolve, reject) => {
                server.close(error => {
                    if (error) reject(error);
                    else resolve();
                });
            });
        }
    } finally {
        try {
            if (mongoose.connection.name === "gradtrack_test") {
                await clearTestDB();
            }
        } finally {
            await disconnectTestDB();
        }
    }
});

// Helpers

let nextId = 1;

const createStudent = async (name = `Student ${nextId}`) => {
    const universityId = `2026${String(nextId++).padStart(7, "0")}`;
    const user = await User.create({ fullName: name, universityId, password: "StudentPass123!", role: "student" });
    return { user, token: generateToken(user), universityId };
};

let nextStaffId = 90001;

const createSupervisor = async () => {
    const user = await User.create({ fullName: "Supervisor", staffId: String(nextStaffId++), password: "SupervisorPass123!", role: "supervisor" });
    return { user, token: generateToken(user) };
};

const api = async (method, path, token, body) => {
    const response = await fetch(`${baseURL}${path}`, {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    });

    return { status: response.status, body: await response.json() };
};

const createTeamFor = async (student, name = "Alpha") => (await api("POST", "/api/teams", student.token, { name })).body.team._id;

const invite = (leader, teamId, student) => api("POST", `/api/teams/${teamId}/invitations`, leader.token, { universityId: student.universityId });

const pendingInvitations = async (student) => (await api("GET", "/api/invitations/me", student.token)).body.invitations;

const joinTeam = async (leader, teamId, student) => {
    await invite(leader, teamId, student);
    const [invitation] = await pendingInvitations(student);
    return api("PATCH", `/api/invitations/${invitation._id}/accept`, student.token);
};

// Teams

test("Student can create a team and becomes its leader", async () => {
    const leader = await createStudent();

    const { status, body } = await api("POST", "/api/teams", leader.token, { name: "Alpha" });

    assert.equal(status, 201);
    assert.equal(body.success, true);
    assert.equal(body.team.leader._id, leader.user._id.toString());
    assert.equal(body.team.members.length, 1);
});

test("Create team validates the name and requires a student", async () => {
    const student = await createStudent();
    const supervisor = await createSupervisor();

    assert.equal((await api("POST", "/api/teams", student.token, { name: "ab" })).status, 400);
    assert.equal((await api("POST", "/api/teams", supervisor.token, { name: "Supervisors" })).status, 403);
    assert.equal((await api("POST", "/api/teams", null, { name: "No token" })).status, 401);
});

test("Student already in a team cannot create another", async () => {
    const leader = await createStudent();
    await createTeamFor(leader);

    const { status } = await api("POST", "/api/teams", leader.token, { name: "Second" });

    assert.equal(status, 409);
});

test("Student can get their own team, or null without one", async () => {
    const leader = await createStudent();
    const loner = await createStudent();
    await createTeamFor(leader);

    assert.equal((await api("GET", "/api/teams/me", leader.token)).body.team.name, "Alpha");
    assert.equal((await api("GET", "/api/teams/me", loner.token)).body.team, null);
});

test("Team information is visible to its members and its own supervisor only", async () => {
    const leader = await createStudent();
    const outsider = await createStudent();
    const supervisor = await createSupervisor();
    const otherSupervisor = await createSupervisor();
    const teamId = await createTeamFor(leader);

    assert.equal((await api("GET", `/api/teams/${teamId}`, supervisor.token)).status, 403, "no supervisor yet");

    // Projects & Proposals sets the supervisor once they accept the team's request
    await Team.updateOne({ _id: teamId }, { supervisor: supervisor.user._id });

    assert.equal((await api("GET", `/api/teams/${teamId}`, leader.token)).status, 200);

    const asSupervisor = await api("GET", `/api/teams/${teamId}`, supervisor.token);
    assert.equal(asSupervisor.status, 200);
    assert.equal(asSupervisor.body.team.supervisor._id, supervisor.user._id.toString());
    assert.equal((await api("GET", "/api/teams/me", leader.token)).body.team.supervisor.staffId, supervisor.user.staffId);

    assert.equal((await api("GET", `/api/teams/${teamId}`, otherSupervisor.token)).status, 403);
    assert.equal((await api("GET", `/api/teams/${teamId}`, outsider.token)).status, 403);
    assert.equal((await api("GET", "/api/teams/not-an-id", leader.token)).status, 400);
});

// Invitations

test("Only the leader can invite, and only free students", async () => {
    const leader = await createStudent();
    const member = await createStudent();
    const other = await createStudent();
    const teamId = await createTeamFor(leader);
    await joinTeam(leader, teamId, member);

    assert.equal((await invite(leader, teamId, other)).status, 201);
    assert.equal((await invite(leader, teamId, other)).status, 409, "duplicate pending invitation");
    assert.equal((await invite(member, teamId, other)).status, 403, "member is not the leader");
    assert.equal((await invite(leader, teamId, leader)).status, 400, "inviting yourself");
    assert.equal((await api("POST", `/api/teams/${teamId}/invitations`, leader.token, { universityId: "20269999999" })).status, 404);
    assert.equal((await api("POST", `/api/teams/${teamId}/invitations`, leader.token, { universityId: "123" })).status, 400);
});

test("Leader sees the team's pending invitations", async () => {
    const leader = await createStudent();
    const member = await createStudent();
    const invited = await createStudent();
    const teamId = await createTeamFor(leader);
    await joinTeam(leader, teamId, member);
    await invite(leader, teamId, invited);

    const { status, body } = await api("GET", `/api/teams/${teamId}/invitations`, leader.token);
    assert.equal(status, 200);
    assert.equal(body.invitations.length, 1);
    assert.equal(body.invitations[0].invitee.universityId, invited.universityId);

    assert.equal((await api("GET", `/api/teams/${teamId}/invitations`, member.token)).status, 403, "member is not the leader");
});

test("Student in another active team cannot be invited", async () => {
    const leaderA = await createStudent();
    const leaderB = await createStudent();
    const teamA = await createTeamFor(leaderA, "Alpha");
    await createTeamFor(leaderB, "Beta");

    assert.equal((await invite(leaderA, teamA, leaderB)).status, 409);
});

test("Student sees pending invitations and can decline", async () => {
    const leader = await createStudent();
    const student = await createStudent();
    const teamId = await createTeamFor(leader);
    await invite(leader, teamId, student);

    const [invitation] = await pendingInvitations(student);
    assert.equal(invitation.team.name, "Alpha");

    assert.equal((await api("PATCH", `/api/invitations/${invitation._id}/decline`, student.token)).status, 200);
    assert.equal((await pendingInvitations(student)).length, 0);
    assert.equal((await api("PATCH", `/api/invitations/${invitation._id}/accept`, student.token)).status, 404, "already answered");
});

test("Accepting an invitation joins the team; others cannot answer it", async () => {
    const leader = await createStudent();
    const student = await createStudent();
    const stranger = await createStudent();
    const teamId = await createTeamFor(leader);
    await invite(leader, teamId, student);
    const [invitation] = await pendingInvitations(student);

    assert.equal((await api("PATCH", `/api/invitations/${invitation._id}/accept`, stranger.token)).status, 404);

    const { status, body } = await api("PATCH", `/api/invitations/${invitation._id}/accept`, student.token);
    assert.equal(status, 200);
    assert.equal(body.team.members.length, 2);
});

test("A student in a team cannot accept a second team's invitation", async () => {
    const leaderA = await createStudent();
    const leaderB = await createStudent();
    const student = await createStudent();
    const teamA = await createTeamFor(leaderA, "Alpha");
    const teamB = await createTeamFor(leaderB, "Beta");
    await invite(leaderA, teamA, student);
    await invite(leaderB, teamB, student);

    const invitations = await pendingInvitations(student);
    const toA = invitations.find((i) => i.team.name === "Alpha");
    const toB = invitations.find((i) => i.team.name === "Beta");

    assert.equal((await api("PATCH", `/api/invitations/${toA._id}/accept`, student.token)).status, 200);
    assert.equal((await api("PATCH", `/api/invitations/${toB._id}/accept`, student.token)).status, 409);
    assert.equal((await Invitation.findById(toB._id)).status, "pending", "a failed accept keeps the invitation");
});

test("A team has at most 4 members including the leader", async () => {
    const leader = await createStudent();
    const teamId = await createTeamFor(leader);
    for (let i = 0; i < 3; i++) await joinTeam(leader, teamId, await createStudent());

    const late = await createStudent();
    assert.equal((await invite(leader, teamId, late)).status, 409, "cannot invite when full");
    assert.equal((await Team.findById(teamId)).members.length, 4);
});

test("Accepting fails when the team filled up after the invitation", async () => {
    const leader = await createStudent();
    const teamId = await createTeamFor(leader);
    const waiting = await createStudent();
    await invite(leader, teamId, waiting);
    for (let i = 0; i < 3; i++) await joinTeam(leader, teamId, await createStudent());

    const [invitation] = await pendingInvitations(waiting);
    assert.equal((await api("PATCH", `/api/invitations/${invitation._id}/accept`, waiting.token)).status, 409);
});

// Concurrency

test("Students accepting at the same moment never overfill the team", async () => {
    const leader = await createStudent();
    const teamId = await createTeamFor(leader);
    for (let i = 0; i < 2; i++) await joinTeam(leader, teamId, await createStudent());

    // One seat left, three students accept at once
    const racers = [await createStudent(), await createStudent(), await createStudent()];
    for (const racer of racers) await invite(leader, teamId, racer);
    const invitations = await Promise.all(racers.map(async (racer) => [racer, (await pendingInvitations(racer))[0]]));

    const results = await Promise.all(invitations.map(([racer, invitation]) => api("PATCH", `/api/invitations/${invitation._id}/accept`, racer.token)));

    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal((await Team.findById(teamId)).members.length, 4);
});

test("A student accepting two teams at the same moment joins only one", async () => {
    const leaderA = await createStudent();
    const leaderB = await createStudent();
    const student = await createStudent();
    const teamA = await createTeamFor(leaderA, "Alpha");
    const teamB = await createTeamFor(leaderB, "Beta");
    await invite(leaderA, teamA, student);
    await invite(leaderB, teamB, student);

    const invitations = await pendingInvitations(student);
    const results = await Promise.all(invitations.map((i) => api("PATCH", `/api/invitations/${i._id}/accept`, student.token)));

    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await Team.countDocuments({ members: student.user._id, status: "active" }), 1);
});

// Removing and leaving

test("Only the leader removes members, and never themselves", async () => {
    const leader = await createStudent();
    const memberA = await createStudent();
    const memberB = await createStudent();
    const teamId = await createTeamFor(leader);
    await joinTeam(leader, teamId, memberA);
    await joinTeam(leader, teamId, memberB);

    assert.equal((await api("DELETE", `/api/teams/${teamId}/members/${memberB.user._id}`, memberA.token)).status, 403);
    assert.equal((await api("DELETE", `/api/teams/${teamId}/members/${leader.user._id}`, leader.token)).status, 400);

    const { status, body } = await api("DELETE", `/api/teams/${teamId}/members/${memberB.user._id}`, leader.token);
    assert.equal(status, 200);
    assert.equal(body.team.members.length, 2);
    assert.equal((await api("DELETE", `/api/teams/${teamId}/members/${memberB.user._id}`, leader.token)).status, 404);
});

test("Members leave freely; the leader leaves last and the team closes", async () => {
    const leader = await createStudent();
    const member = await createStudent();
    const outsider = await createStudent();
    const supervisor = await createSupervisor();
    const teamId = await createTeamFor(leader);
    await joinTeam(leader, teamId, member);
    await Team.updateOne({ _id: teamId }, { supervisor: supervisor.user._id });

    assert.equal((await api("POST", `/api/teams/${teamId}/leave`, leader.token)).status, 400, "leader with members");
    assert.equal((await api("POST", `/api/teams/${teamId}/leave`, outsider.token)).status, 404);
    assert.equal((await api("POST", `/api/teams/${teamId}/leave`, member.token)).status, 200);
    assert.equal((await api("POST", `/api/teams/${teamId}/leave`, leader.token)).status, 200);

    const closed = await Team.findById(teamId);
    assert.equal(closed.status, "inactive");
    assert.equal(closed.supervisor, null, "a closed team has no supervisor");
    assert.equal((await api("GET", "/api/teams/me", leader.token)).body.team, null);
    assert.equal((await api("POST", "/api/teams", leader.token, { name: "Alpha Two" })).status, 201, "free to start again");
});
