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

test("team leader can assign an active supervisor", async () => {
    const data = await users();
    const response = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.leader)}`)
        .send({ supervisorId: data.supervisor._id.toString() });
    assert.equal(response.status, 200);
    assert.equal(response.body.team.supervisor._id, data.supervisor._id.toString());
});

test("non-leaders cannot assign supervisors and students are not valid supervisors", async () => {
    const data = await users();
    const memberResponse = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.member)}`)
        .send({ supervisorId: data.supervisor._id.toString() });
    assert.equal(memberResponse.status, 403);
    const studentResponse = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
        .set("Authorization", `Bearer ${generateToken(data.leader)}`)
        .send({ supervisorId: data.member._id.toString() });
    assert.equal(studentResponse.status, 404);
});
