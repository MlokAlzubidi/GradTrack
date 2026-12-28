import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import createApp from "../app.js";
import generateToken from "../utils/generateToken.js";
import User from "../models/user.model.js";
import Team from "../models/team.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testSetup.js";

const app = createApp();
let sequence = 0;
before(async () => connectTestDB());
beforeEach(async () => { await clearTestDB(); sequence += 1; });
after(async () => disconnectTestDB());

const users = async () => {
    const leader = await User.create({ fullName: "Team Leader", universityId: String(20264000000 + sequence), password: "Password123!", role: "student" });
    const member = await User.create({ fullName: "Team Member", universityId: String(20265000000 + sequence), password: "Password123!", role: "student" });
    const supervisor = await User.create({ fullName: "Assigned Supervisor", staffId: String(94000 + sequence), password: "Password123!", role: "supervisor" });
    const team = await Team.create({ name: `Assignment Team ${sequence}`, leader: leader._id, members: [leader._id, member._id] });
    return { leader, member, supervisor, team };
};

test("supervisor can select an active team using the authenticated identity", async () => {
    const data = await users();
    const response = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.supervisor)}`)
        .send({});
    assert.equal(response.status, 200);
    assert.equal(response.body.team.supervisor._id, data.supervisor._id.toString());
});

test("students and team leaders cannot assign supervisors", async () => {
    const data = await users();
    const memberResponse = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.member)}`)
        .send({});
    assert.equal(memberResponse.status, 403);
    const leaderResponse = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.leader)}`)
        .send({});
    assert.equal(leaderResponse.status, 403);
});

test("cannot select an inactive, missing, or already supervised team", async () => {
    const data = await users();
    const first = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.supervisor)}`).send({});
    assert.equal(first.status, 200);

    const secondSupervisor = await User.create({ fullName: "Second Supervisor", staffId: String(95000 + sequence), password: "Password123!", role: "supervisor" });
    const duplicate = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(secondSupervisor)}`).send({});
    assert.equal(duplicate.status, 409);

    const missing = await request(app).patch("/api/teams/507f1f77bcf86cd799439011/supervisor")
        .set("Authorization", `Bearer ${generateToken(secondSupervisor)}`).send({});
    assert.equal(missing.status, 404);

    const inactive = await Team.create({ name: `Inactive ${sequence}`, leader: data.leader._id, members: [data.leader._id], status: "inactive" });
    const inactiveResponse = await request(app).patch(`/api/teams/${inactive._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(secondSupervisor)}`).send({});
    assert.equal(inactiveResponse.status, 409);
});

test("only the assigned supervisor can use supervisor-level team access", async () => {
    const data = await users();
    await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.supervisor)}`).send({});

    const otherSupervisor = await User.create({ fullName: "Other Supervisor", staffId: String(96000 + sequence), password: "Password123!", role: "supervisor" });
    const denied = await request(app).get(`/api/teams/${data.team._id}`)
        .set("Authorization", `Bearer ${generateToken(otherSupervisor)}`);
    assert.equal(denied.status, 403);
});
