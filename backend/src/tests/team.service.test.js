import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { createTeamService } from "../services/team.service.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testSetup.js";

const service = createTeamService({ TeamModel: Team, UserModel: User });
let sequence = 0;

before(async () => connectTestDB());
beforeEach(async () => { await clearTestDB(); sequence += 1; });
after(async () => disconnectTestDB());

const student = (label) => User.create({
    fullName: `${label} ${sequence}`,
    universityId: String(20267000000 + sequence + Math.floor(Math.random() * 1000)),
    password: "Password123!",
    role: "student"
});

const supervisor = () => User.create({
    fullName: `Supervisor ${sequence}`,
    staffId: String(97000 + sequence),
    password: "Password123!",
    role: "supervisor"
});

test("regular members leave without changing the leader", async () => {
    const leader = await student("Leader");
    const member = await student("Member");
    const team = await Team.create({ name: `Team ${sequence}`, leader: leader._id, members: [leader._id, member._id] });

    await service.leaveTeam(team._id, member._id);
    const updated = await Team.findById(team._id);
    assert.deepEqual(updated.members.map(String), [String(leader._id)]);
    assert.equal(updated.leader.toString(), leader._id.toString());
    assert.equal(updated.status, "active");
});

test("leader departure atomically transfers leadership to the first remaining member", async () => {
    const leader = await student("Leader");
    const first = await student("First");
    const second = await student("Second");
    const team = await Team.create({ name: `Team ${sequence}`, leader: leader._id, members: [leader._id, first._id, second._id] });

    const result = await service.leaveTeam(team._id, leader._id);
    const updated = await Team.findById(team._id);
    assert.equal(result.message, "You left the team. Leadership was transferred.");
    assert.equal(updated.leader.toString(), first._id.toString());
    assert.deepEqual(updated.members.map(String), [String(first._id), String(second._id)]);
    assert.equal(updated.status, "active");
    assert.equal(updated.isLeader(leader._id), false);
    assert.equal(updated.isLeader(first._id), true);
});

test("a sole leader leaving deactivates the team and clears its supervisor", async () => {
    const leader = await student("Leader");
    const assignedSupervisor = await supervisor();
    const team = await Team.create({ name: `Team ${sequence}`, leader: leader._id, members: [leader._id], supervisor: assignedSupervisor._id });

    await service.leaveTeam(team._id, leader._id);
    const updated = await Team.findById(team._id);
    assert.equal(updated.status, "inactive");
    assert.equal(updated.supervisor, null);
    assert.deepEqual(updated.members.map(String), [String(leader._id)]);
});

test("a failed leave does not modify team membership", async () => {
    const leader = await student("Leader");
    const member = await student("Member");
    const outsider = await student("Outsider");
    const team = await Team.create({ name: `Team ${sequence}`, leader: leader._id, members: [leader._id, member._id] });

    await assert.rejects(service.leaveTeam(team._id, outsider._id), { message: "You are not a member of this team." });
    const unchanged = await Team.findById(team._id);
    assert.equal(unchanged.leader.toString(), leader._id.toString());
    assert.deepEqual(unchanged.members.map(String), [String(leader._id), String(member._id)]);
});
