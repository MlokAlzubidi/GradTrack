import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { createInvitationService } from "../services/invitation.service.js";
import Invitation from "../models/invitation.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testSetup.js";

const service = createInvitationService({ InvitationModel: Invitation, TeamModel: Team, UserModel: User });
let sequence = 0;

before(async () => connectTestDB());
beforeEach(async () => { await clearTestDB(); sequence += 1; });
after(async () => disconnectTestDB());

const makeStudent = (label, offset = 0) => User.create({
    fullName: `${label} ${sequence}`,
    universityId: String(20268000000 + sequence * 10 + offset),
    password: "Password123!",
    role: "student"
});

const makeTeam = async (leader, members = []) => Team.create({
    name: `Team ${sequence}-${Math.random()}`,
    leader: leader._id,
    members: [leader._id, ...members.map((member) => member._id)]
});

test("creates invitations only for eligible students and rejects duplicates", async () => {
    const leader = await makeStudent("Leader");
    const invitee = await makeStudent("Invitee", 1);
    const team = await makeTeam(leader);

    const invitation = await service.createInvitation(team._id, leader._id, invitee.universityId);
    assert.equal(invitation.status, "pending");
    await assert.rejects(
        service.createInvitation(team._id, leader._id, invitee.universityId),
        { message: "A pending invitation already exists for this student." }
    );
});

test("allows pending invitations from different teams when the student has no active team", async () => {
    const firstLeader = await makeStudent("First leader");
    const secondLeader = await makeStudent("Second leader", 1);
    const invitee = await makeStudent("Invitee", 2);
    const firstTeam = await makeTeam(firstLeader);
    const secondTeam = await makeTeam(secondLeader);

    await service.createInvitation(firstTeam._id, firstLeader._id, invitee.universityId);
    await service.createInvitation(secondTeam._id, secondLeader._id, invitee.universityId);
    assert.equal(await Invitation.countDocuments({ invitee: invitee._id, status: "pending" }), 2);
});

test("rejects invitations from non-leaders, inactive students, active-team students, and full teams", async () => {
    const leader = await makeStudent("Leader");
    const otherLeader = await makeStudent("Other", 1);
    const invitee = await makeStudent("Invitee", 2);
    const inactive = await makeStudent("Inactive", 3);
    inactive.isActive = false;
    await inactive.save();
    const team = await makeTeam(leader);
    await makeTeam(otherLeader, [invitee]);

    await assert.rejects(service.createInvitation(team._id, otherLeader._id, invitee.universityId), { message: "Only the team leader can invite members." });
    await assert.rejects(service.createInvitation(team._id, leader._id, inactive.universityId), { message: "No active student found with this university ID." });
    await assert.rejects(service.createInvitation(team._id, leader._id, invitee.universityId), { message: "This student is already a member of an active team." });
    const fillerOne = await makeStudent("Filler one", 4);
    const fillerTwo = await makeStudent("Filler two", 5);
    const fillerThree = await makeStudent("Filler three", 6);
    await Team.updateOne({ _id: team._id }, { $set: { members: [leader._id, fillerOne._id, fillerTwo._id, fillerThree._id] } });
    await assert.rejects(service.createInvitation(team._id, leader._id, inactive.universityId), { message: `The team is full (4 members).` });
});

test("acceptance and decline enforce ownership and one-time status transitions", async () => {
    const leader = await makeStudent("Leader");
    const invitee = await makeStudent("Invitee", 1);
    const outsider = await makeStudent("Outsider", 2);
    const team = await makeTeam(leader);
    const invitation = await service.createInvitation(team._id, leader._id, invitee.universityId);

    await assert.rejects(service.acceptInvitation(invitation._id, outsider._id), { message: "Invitation not found or already answered." });
    const accepted = await service.acceptInvitation(invitation._id, invitee._id);
    assert.equal(accepted.invitation.status, "accepted");
    assert.equal((await Team.findById(team._id)).hasMember(invitee._id), true);
    await assert.rejects(service.acceptInvitation(invitation._id, invitee._id), { message: "Invitation not found or already answered." });

    const secondInvitee = await makeStudent("Second", 3);
    const secondInvitation = await service.createInvitation(team._id, leader._id, secondInvitee.universityId);
    const declined = await service.declineInvitation(secondInvitation._id, secondInvitee._id);
    assert.equal(declined.status, "declined");
    assert.ok(declined.respondedAt);
    await assert.rejects(service.declineInvitation(secondInvitation._id, secondInvitee._id), { message: "Invitation not found or already answered." });
});

test("failed acceptance due to existing team membership leaves invitation pending", async () => {
    const leader = await makeStudent("Leader");
    const invitee = await makeStudent("Invitee", 1);
    const currentLeader = await makeStudent("Current", 2);
    const targetTeam = await makeTeam(leader);
    await makeTeam(currentLeader, [invitee]);
    const invitation = await service.createInvitation(targetTeam._id, leader._id, invitee.universityId);

    await assert.rejects(service.acceptInvitation(invitation._id, invitee._id), { message: "You are already a member of an active team." });
    assert.equal((await Invitation.findById(invitation._id)).status, "pending");
});
