import test from "node:test";
import assert from "node:assert/strict";

import { createTeamNotifier } from "../services/teamNotification.service.js";

const setup = ({ failFor } = {}) => {
    const sent = [];
    const notifier = createTeamNotifier({
        notify: async (data) => {
            if (failFor && String(data.recipient) === failFor) throw new Error("offline");
            sent.push(data);
        }
    });
    return { sent, notifier };
};

const team = { _id: "t1", name: "Locaco", leader: "lead", members: ["lead", "m1", "m2"] };

test("an invitation notifies the invited student", async () => {
    const { sent, notifier } = setup();
    await notifier.invitationSent({ team, inviteeId: "new", senderId: "lead" });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].recipient, "new");
    assert.equal(sent[0].sender, "lead");
    assert.equal(sent[0].source, "user");
    assert.deepEqual(sent[0].relatedEntity, { model: "Team", id: "t1" });
    assert.match(sent[0].message, /Locaco/);
});

test("accepting notifies every other member but not the new member", async () => {
    const { sent, notifier } = setup();
    await notifier.invitationAccepted({ team: { ...team, members: [...team.members, "new"] }, studentId: "new", studentName: "Sara" });
    assert.deepEqual(sent.map((n) => n.recipient).sort(), ["lead", "m1", "m2"]);
    assert.ok(sent.every((n) => n.type === "team_member_joined"));
});

test("declining notifies only the leader, also when the leader is populated", async () => {
    const { sent, notifier } = setup();
    await notifier.invitationDeclined({ team: { ...team, leader: { _id: "lead" } }, studentId: "new", studentName: "Sara" });
    assert.deepEqual(sent.map((n) => n.recipient), ["lead"]);
});

test("the person who acted is never notified", async () => {
    const { sent, notifier } = setup();
    await notifier.teamDissolved({ team: { ...team, members: [{ _id: "lead" }, { _id: "sup" }] }, senderId: "sup" });
    assert.deepEqual(sent.map((n) => n.recipient), ["lead"]);
});

test("changing the leader tells the new leader and the rest separately", async () => {
    const { sent, notifier } = setup();
    await notifier.leaderChanged({ team, newLeaderId: "m1", newLeaderName: "Heba", senderId: "sup" });
    const toNewLeader = sent.filter((n) => n.recipient === "m1");
    assert.equal(toNewLeader.length, 1);
    assert.match(toNewLeader[0].title, /You are the team leader/);
    assert.deepEqual(sent.filter((n) => n.recipient !== "m1").map((n) => n.recipient).sort(), ["lead", "m2"]);
});

test("a failed notification does not fail the team action or stop the others", async () => {
    const { sent, notifier } = setup({ failFor: "m1" });
    await assert.doesNotReject(notifier.invitationAccepted({ team, studentId: "new", studentName: "Sara" }));
    assert.deepEqual(sent.map((n) => n.recipient).sort(), ["lead", "m2"]);
});
