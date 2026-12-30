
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
let nextStaffId = 80001;

const createStudent = async (name = `Student ${nextId}`) => {
    const universityId = `2027${String(nextId++).padStart(7, "0")}`;
    const user = await User.create({ fullName: name, universityId, password: "StudentPass123!", role: "student" });
    return { user, token: generateToken(user), universityId, id: user._id.toString() };
};

const createSupervisor = async () => {
    const user = await User.create({ fullName: "Supervisor", staffId: String(nextStaffId++), password: "SupervisorPass123!", role: "supervisor" });
    return { user, token: generateToken(user), id: user._id.toString() };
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

// A team led by the first student, with the given supervisor (set by Projects & Proposals in the app)
const createSupervisedTeam = async (supervisor, students, name = "Alpha") => {
    const [leader] = students;
    const team = await Team.create({
        name,
        leader: leader.user._id,
        members: students.map((student) => student.user._id),
        supervisor: supervisor ? supervisor.user._id : null
    });
    return team._id.toString();
};

const membersOf = async (teamId) => (await Team.findById(teamId)).members.map(String);

// Access

test("A supervisor lists only their own active teams", async () => {
    const supervisor = await createSupervisor();
    const otherSupervisor = await createSupervisor();
    await createSupervisedTeam(supervisor, [await createStudent()], "Bravo");
    await createSupervisedTeam(supervisor, [await createStudent()], "Alpha");
    await createSupervisedTeam(otherSupervisor, [await createStudent()], "Other");
    const closedId = await createSupervisedTeam(supervisor, [await createStudent()], "Closed");
    await Team.updateOne({ _id: closedId }, { status: "inactive" });

    const { status, body } = await api("GET", "/api/teams/supervised", supervisor.token);

    assert.equal(status, 200);
    assert.deepEqual(body.teams.map((team) => team.name), ["Alpha", "Bravo"]);

    const student = await createStudent();
    assert.equal((await api("GET", "/api/teams/supervised", student.token)).status, 403);
});

test("Only the team's own supervisor can manage it", async () => {
    const supervisor = await createSupervisor();
    const otherSupervisor = await createSupervisor();
    const leader = await createStudent();
    const member = await createStudent();
    const newcomer = await createStudent();
    const teamId = await createSupervisedTeam(supervisor, [leader, member]);

    const attempts = (token) => [
        api("POST", `/api/teams/${teamId}/supervisor/members`, token, { universityId: newcomer.universityId }),
        api("DELETE", `/api/teams/${teamId}/supervisor/members/${member.id}`, token),
        api("PATCH", `/api/teams/${teamId}/supervisor/leader`, token, { userId: member.id }),
        api("POST", `/api/teams/${teamId}/supervisor/dissolve`, token)
    ];

    for (const result of await Promise.all(attempts(otherSupervisor.token))) {
        assert.equal(result.status, 403, "another supervisor");
    }

    for (const result of await Promise.all(attempts(leader.token))) {
        assert.equal(result.status, 403, "a student, even the leader");
    }

    assert.deepEqual(await membersOf(teamId), [leader.id, member.id], "nothing changed");
    assert.equal((await api("POST", "/api/teams/not-an-id/supervisor/dissolve", supervisor.token)).status, 400);
});

// Add a student

test("Supervisor adds a free student, and their pending invitations are declined", async () => {
    const supervisor = await createSupervisor();
    const leader = await createStudent();
    const student = await createStudent();
    const otherLeader = await createStudent();
    const teamId = await createSupervisedTeam(supervisor, [leader]);
    const otherTeamId = await createSupervisedTeam(null, [otherLeader], "Other");
    await Invitation.create({ team: otherTeamId, invitee: student.user._id, invitedBy: otherLeader.user._id });

    const { status, body } = await api("POST", `/api/teams/${teamId}/supervisor/members`, supervisor.token, { universityId: student.universityId });

    assert.equal(status, 200);
    assert.equal(body.team.members.length, 2);
    assert.equal(body.team.members[1].universityId, student.universityId);
    assert.equal((await Invitation.findOne({ invitee: student.user._id })).status, "declined");
});

test("Supervisor cannot add a student who is unknown, already in a team, or to a full team", async () => {
    const supervisor = await createSupervisor();
    const students = [await createStudent(), await createStudent(), await createStudent(), await createStudent()];
    const busy = await createStudent();
    const free = await createStudent();
    const fullTeamId = await createSupervisedTeam(supervisor, students, "Full");
    const teamId = await createSupervisedTeam(supervisor, [busy], "Busy");
    const add = (id, universityId) => api("POST", `/api/teams/${id}/supervisor/members`, supervisor.token, { universityId });

    assert.equal((await add(fullTeamId, free.universityId)).status, 409, "team is full");
    assert.equal((await add(teamId, busy.universityId)).status, 409, "already in this team");
    assert.equal((await add(fullTeamId, busy.universityId)).status, 409, "in another team");
    assert.equal((await add(teamId, "99999999999")).status, 404);
    assert.equal((await add(teamId, "123")).status, 400);
});

test("Two students added at the same moment never overfill the team", async () => {
    const supervisor = await createSupervisor();
    const teamId = await createSupervisedTeam(supervisor, [await createStudent(), await createStudent(), await createStudent()]);
    const first = await createStudent();
    const second = await createStudent();

    const results = await Promise.all([first, second].map((student) =>
        api("POST", `/api/teams/${teamId}/supervisor/members`, supervisor.token, { universityId: student.universityId })
    ));

    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    assert.equal((await membersOf(teamId)).length, 4);
});

// Remove a member

test("Supervisor removes a member but not the leader", async () => {
    const supervisor = await createSupervisor();
    const leader = await createStudent();
    const member = await createStudent();
    const outsider = await createStudent();
    const teamId = await createSupervisedTeam(supervisor, [leader, member]);
    const remove = (userId) => api("DELETE", `/api/teams/${teamId}/supervisor/members/${userId}`, supervisor.token);

    assert.equal((await remove(leader.id)).status, 400);
    assert.equal((await remove(outsider.id)).status, 404);
    assert.equal((await remove("bad-id")).status, 400);

    const { status, body } = await remove(member.id);
    assert.equal(status, 200);
    assert.equal(body.team.members.length, 1);
    assert.equal((await api("GET", "/api/teams/me", member.token)).body.team, null, "free to join another team");
});

// Change the leader

test("Supervisor makes another member the leader", async () => {
    const supervisor = await createSupervisor();
    const leader = await createStudent();
    const member = await createStudent();
    const outsider = await createStudent();
    const teamId = await createSupervisedTeam(supervisor, [leader, member]);
    const makeLeader = (userId) => api("PATCH", `/api/teams/${teamId}/supervisor/leader`, supervisor.token, { userId });

    assert.equal((await makeLeader(outsider.id)).status, 400, "not a member");
    assert.equal((await makeLeader(leader.id)).status, 400, "already the leader");
    assert.equal((await makeLeader("123")).status, 400);

    const { status, body } = await makeLeader(member.id);
    assert.equal(status, 200);
    assert.equal(body.team.leader._id, member.id);

    // The new leader manages the team; the old one is now a normal member
    assert.equal((await api("DELETE", `/api/teams/${teamId}/members/${leader.id}`, member.token)).status, 200);
});

// Move a member

test("Supervisor moves a member to another of their teams", async () => {
    const supervisor = await createSupervisor();
    const leaderA = await createStudent();
    const member = await createStudent();
    const leaderB = await createStudent();
    const teamA = await createSupervisedTeam(supervisor, [leaderA, member], "Alpha");
    const teamB = await createSupervisedTeam(supervisor, [leaderB], "Bravo");

    const { status, body } = await api("POST", `/api/teams/${teamA}/supervisor/move`, supervisor.token, { userId: member.id, targetTeamId: teamB });

    assert.equal(status, 200);
    assert.equal(body.from.members.length, 1);
    assert.equal(body.to.members.length, 2);
    assert.deepEqual(await membersOf(teamA), [leaderA.id]);
    assert.deepEqual(await membersOf(teamB), [leaderB.id, member.id]);
});

test("A move that cannot finish leaves both teams unchanged", async () => {
    const supervisor = await createSupervisor();
    const otherSupervisor = await createSupervisor();
    const leaderA = await createStudent();
    const member = await createStudent();
    const fullStudents = [await createStudent(), await createStudent(), await createStudent(), await createStudent()];
    const teamA = await createSupervisedTeam(supervisor, [leaderA, member], "Alpha");
    const fullTeam = await createSupervisedTeam(supervisor, fullStudents, "Full");
    const foreignTeam = await createSupervisedTeam(otherSupervisor, [await createStudent()], "Foreign");
    const move = (body) => api("POST", `/api/teams/${teamA}/supervisor/move`, supervisor.token, body);

    assert.equal((await move({ userId: member.id, targetTeamId: fullTeam })).status, 409, "target is full");
    assert.equal((await move({ userId: member.id, targetTeamId: foreignTeam })).status, 403, "another supervisor's team");
    assert.equal((await move({ userId: leaderA.id, targetTeamId: foreignTeam })).status, 403);
    assert.equal((await move({ userId: member.id, targetTeamId: teamA })).status, 400, "same team");
    assert.equal((await move({ userId: fullStudents[1].id, targetTeamId: fullTeam })).status, 404, "not in the source team");
    assert.equal((await move({ userId: member.id })).status, 400, "missing target");

    assert.deepEqual(await membersOf(teamA), [leaderA.id, member.id], "the member is still in the first team");
    assert.equal((await membersOf(fullTeam)).length, 4);
});

test("The leader cannot be moved until another member leads", async () => {
    const supervisor = await createSupervisor();
    const leaderA = await createStudent();
    const leaderB = await createStudent();
    const teamA = await createSupervisedTeam(supervisor, [leaderA, await createStudent()], "Alpha");
    const teamB = await createSupervisedTeam(supervisor, [leaderB], "Bravo");

    const { status } = await api("POST", `/api/teams/${teamA}/supervisor/move`, supervisor.token, { userId: leaderA.id, targetTeamId: teamB });

    assert.equal(status, 400);
    assert.equal((await membersOf(teamA)).length, 2);
});

// Dissolve

test("Supervisor dissolves a team; its members are free and its invitations closed", async () => {
    const supervisor = await createSupervisor();
    const leader = await createStudent();
    const member = await createStudent();
    const invited = await createStudent();
    const teamId = await createSupervisedTeam(supervisor, [leader, member]);
    await Invitation.create({ team: teamId, invitee: invited.user._id, invitedBy: leader.user._id });

    const { status } = await api("POST", `/api/teams/${teamId}/supervisor/dissolve`, supervisor.token);

    assert.equal(status, 200);

    const team = await Team.findById(teamId);
    assert.equal(team.status, "inactive");
    assert.equal(team.supervisor, null);
    assert.equal((await Invitation.findOne({ team: teamId })).status, "declined");
    assert.equal((await api("GET", "/api/teams/supervised", supervisor.token)).body.teams.length, 0);
    assert.equal((await api("POST", "/api/teams", member.token, { name: "Fresh Start" })).status, 201, "members can start again");
    assert.equal((await api("POST", `/api/teams/${teamId}/supervisor/dissolve`, supervisor.token)).status, 404, "already dissolved");
});
