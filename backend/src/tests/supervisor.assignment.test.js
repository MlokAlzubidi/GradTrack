import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import createApp from "../app.js";
import generateToken from "../utils/generateToken.js";
import User from "../models/user.model.js";
import Team from "../models/team.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testSetup.js";

// The team chooses its supervisor: the leader sends a request from Projects & Proposals and
// the supervisor accepts or declines it there. Teams never assign a supervisor directly.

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

test("a supervisor cannot pick a team, and a team cannot skip the supervisor's approval", async () => {
    const data = await users();

    for (const user of [data.supervisor, data.leader]) {
        const response = await request(app).patch(`/api/teams/${data.team._id}/supervisor`)
            .set("Authorization", `Bearer ${generateToken(user)}`)
            .send({ supervisorId: data.supervisor._id.toString() });
        assert.equal(response.status, 404, "there is no direct assignment route");
    }

    assert.equal((await Team.findById(data.team._id)).supervisor, null, "the team still has no supervisor");
});

test("a supervisor without an accepted request cannot view the team", async () => {
    const data = await users();

    const response = await request(app).get(`/api/teams/${data.team._id}`)
        .set("Authorization", `Bearer ${generateToken(data.supervisor)}`);

    assert.equal(response.status, 403);
});

test("only the accepted supervisor gets supervisor-level team access", async () => {
    const data = await users();
    // Set when the supervisor accepts the team's request in Projects & Proposals
    await Team.updateOne({ _id: data.team._id }, { supervisor: data.supervisor._id });

    const allowed = await request(app).get(`/api/teams/${data.team._id}`)
        .set("Authorization", `Bearer ${generateToken(data.supervisor)}`);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.team.supervisor._id, data.supervisor._id.toString());

    const otherSupervisor = await User.create({ fullName: "Other Supervisor", staffId: String(96000 + sequence), password: "Password123!", role: "supervisor" });
    const denied = await request(app).get(`/api/teams/${data.team._id}`)
        .set("Authorization", `Bearer ${generateToken(otherSupervisor)}`);
    assert.equal(denied.status, 403);
});
