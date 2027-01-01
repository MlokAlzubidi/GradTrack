
import mongoose from "mongoose";
import { teamNotifier } from "../services/teamNotification.service.js";
import Team, { MAX_TEAM_SIZE } from "../models/team.model.js";
import Invitation from "../models/invitation.model.js";
import User from "../models/user.model.js";
import { createNotification } from "../services/notification.service.js";

const USER_FIELDS = "fullName email universityId staffId role";
const DUPLICATE_KEY = 11000;

// An expected failure with the status code to send back
class SupervisorTeamError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

const sendError = (res, error, context) => {
    if (error instanceof SupervisorTeamError) {
        return res.status(error.statusCode).json({ success: false, message: error.message });
    }

    // The unique index on active members rejects a student joining a second team at the same moment
    if (error.code === DUPLICATE_KEY) {
        return res.status(409).json({ success: false, message: "This student is already a member of an active team." });
    }

    console.error(`${context} error:`, error.message);

    return res.status(500).json({ success: false, message: `Failed to ${context.toLowerCase()}.` });
};

const checkId = (id, label) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new SupervisorTeamError(400, `Invalid ${label} ID.`);
    }
};

const notify = async (data) => {
    try {
        await createNotification(data);
    } catch (error) {
        console.error("Supervisor team notification failed:", error.message);
    }
};

// Load an active team and make sure the current user is its supervisor
const loadSupervisedTeam = async (teamId, supervisorId, session = null) => {
    checkId(teamId, "team");

    const team = await Team.findOne({ _id: teamId, status: "active" }).session(session);

    if (!team) {
        throw new SupervisorTeamError(404, "Team not found.");
    }

    if (!team.isSupervisor(supervisorId)) {
        throw new SupervisorTeamError(403, "Only the team's supervisor can manage this team.");
    }

    return team;
};

// The student's other pending invitations can no longer be accepted once they join a team
const declinePendingInvitationsOf = (userId, session = null) => Invitation.updateMany(
    { invitee: userId, status: "pending" },
    { status: "declined", respondedAt: new Date() },
    { session }
);

const populated = (team) => team.populate("leader members supervisor", USER_FIELDS);

// List the active teams the current supervisor is responsible for
export const getSupervisedTeams = async (req, res) => {
    try {
        const teams = await Team.find({ supervisor: req.user.userId, status: "active" })
            .sort({ name: 1 })
            .populate("leader members", USER_FIELDS);

        return res.status(200).json({
            success: true,
            message: "Teams retrieved successfully.",
            teams
        });

    } catch (error) {
        return sendError(res, error, "Retrieve teams");
    }
};

// Add a student to the team by university ID (team's supervisor only)
export const addMember = async (req, res) => {
    try {
        const team = await loadSupervisedTeam(req.params.id, req.user.userId);

        const student = await User.findOne({ universityId: req.body.universityId, role: "student" });

        if (!student || !student.isActive) {
            throw new SupervisorTeamError(404, "No student found with this university ID.");
        }

        if (team.hasMember(student._id)) {
            throw new SupervisorTeamError(409, "This student is already in the team.");
        }

        if (await Team.exists({ members: student._id, status: "active" })) {
            throw new SupervisorTeamError(409, "This student is already a member of an active team.");
        }

        // The free seat check and the push run as one atomic operation
        const updated = await Team.findOneAndUpdate(
            {
                _id: team._id,
                status: "active",
                members: { $ne: student._id },
                [`members.${MAX_TEAM_SIZE - 1}`]: { $exists: false }
            },
            { $push: { members: student._id } },
            { returnDocument: "after" }
        );

        if (!updated) {
            throw new SupervisorTeamError(409, `The team is full (${MAX_TEAM_SIZE} members).`);
        }

        await declinePendingInvitationsOf(student._id);
        await populated(updated);
        await teamNotifier.addedBySupervisor({ team: updated, studentId: student._id, studentName: student.fullName, senderId: req.user.userId });

        await notify({
            recipient: student._id,
            sender: req.user.userId,
            source: "user",
            type: "team_member_joined",
            title: "Added to a team",
            message: `Your supervisor added you to ${team.name}.`,
            relatedEntity: { model: "Team", id: team._id }
        });

        return res.status(200).json({
            success: true,
            message: "Student added to the team.",
            team: updated
        });

    } catch (error) {
        return sendError(res, error, "Add member");
    }
};

// Remove a member from the team (team's supervisor only; the leader must be changed first)
export const removeMember = async (req, res) => {
    try {
        const team = await loadSupervisedTeam(req.params.id, req.user.userId);
        checkId(req.params.userId, "user");

        if (team.isLeader(req.params.userId)) {
            throw new SupervisorTeamError(400, "Choose a new team leader before removing the current one.");
        }

        // The leader check is repeated inside the update in case the leader changes at the same moment
        const updated = await Team.findOneAndUpdate(
            { _id: team._id, status: "active", members: req.params.userId, leader: { $ne: req.params.userId } },
            { $pull: { members: req.params.userId } },
            { returnDocument: "after" }
        );

        if (!updated) {
            throw new SupervisorTeamError(404, "This student is not a member of the team.");
        }

        await populated(updated);
        await teamNotifier.memberRemoved({ team: updated, removedId: req.params.userId, senderId: req.user.userId });

        await notify({
            recipient: req.params.userId,
            sender: req.user.userId,
            source: "user",
            type: "team_member_removed",
            title: "Removed from team",
            message: `Your supervisor removed you from ${team.name}.`,
            relatedEntity: { model: "Team", id: team._id }
        });

        return res.status(200).json({
            success: true,
            message: "Member removed successfully.",
            team: updated
        });

    } catch (error) {
        return sendError(res, error, "Remove member");
    }
};

// Make another member the team leader (team's supervisor only)
export const changeLeader = async (req, res) => {
    try {
        const team = await loadSupervisedTeam(req.params.id, req.user.userId);
        const { userId } = req.body;

        if (!team.hasMember(userId)) {
            throw new SupervisorTeamError(400, "The new leader must be a member of the team.");
        }

        if (team.isLeader(userId)) {
            throw new SupervisorTeamError(400, "This student is already the team leader.");
        }

        const updated = await Team.findOneAndUpdate(
            { _id: team._id, status: "active", members: userId },
            { leader: userId },
            { returnDocument: "after" }
        );

        if (!updated) {
            throw new SupervisorTeamError(404, "This student is not a member of the team.");
        }

        await Promise.all([
            notify({
                recipient: team.leader,
                sender: req.user.userId,
                source: "user",
                type: "team_leader_changed",
                title: "Team leader changed",
                message: `You are no longer the leader of ${team.name}.`,
                relatedEntity: { model: "Team", id: team._id }
            }),
            notify({
                recipient: userId,
                sender: req.user.userId,
                source: "user",
                type: "team_leader_changed",
                title: "You are the new team leader",
                message: `Your supervisor appointed you as leader of ${team.name}.`,
                relatedEntity: { model: "Team", id: team._id }
            })
        ]);

        await populated(updated);
        const newLeader = updated.members.find((member) => String(member._id) === String(userId));
        await teamNotifier.leaderChanged({ team: updated, newLeaderId: userId, newLeaderName: newLeader?.fullName || "A member", senderId: req.user.userId });

        return res.status(200).json({
            success: true,
            message: "Team leader changed successfully.",
            team: updated
        });

    } catch (error) {
        return sendError(res, error, "Change team leader");
    }
};

// Move a member to another team of the same supervisor (the leader must be changed first)
export const moveMember = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { userId, targetTeamId } = req.body;
        let source;
        let target;

        // Leaving one team and joining the other succeed or fail together
        await session.withTransaction(async () => {
            source = await loadSupervisedTeam(req.params.id, req.user.userId, session);

            if (String(source._id) === targetTeamId) {
                throw new SupervisorTeamError(400, "The student is already in this team.");
            }

            target = await loadSupervisedTeam(targetTeamId, req.user.userId, session);

            if (!source.hasMember(userId)) {
                throw new SupervisorTeamError(404, "This student is not a member of the team.");
            }

            if (source.isLeader(userId)) {
                throw new SupervisorTeamError(400, "Choose a new team leader before moving the current one.");
            }

            await Team.updateOne({ _id: source._id }, { $pull: { members: userId } }, { session });

            target = await Team.findOneAndUpdate(
                {
                    _id: target._id,
                    status: "active",
                    members: { $ne: userId },
                    [`members.${MAX_TEAM_SIZE - 1}`]: { $exists: false }
                },
                { $push: { members: userId } },
                { returnDocument: "after", session }
            );

            if (!target) {
                throw new SupervisorTeamError(409, `The target team is full (${MAX_TEAM_SIZE} members).`);
            }

            source = await Team.findById(source._id).session(session);
        });

        await Promise.all([populated(source), populated(target)]);
        const moved = target.members.find((member) => String(member._id) === String(req.body.userId));
        await teamNotifier.memberMoved({ from: source, to: target, studentId: req.body.userId, studentName: moved?.fullName || "A member", senderId: req.user.userId });

        return res.status(200).json({
            success: true,
            message: "Student moved successfully.",
            from: source,
            to: target
        });

    } catch (error) {
        return sendError(res, error, "Move member");
    } finally {
        await session.endSession();
    }
};

// Dissolve the team: it becomes inactive and its members are free to join other teams
export const dissolveTeam = async (req, res) => {
    try {
        const team = await loadSupervisedTeam(req.params.id, req.user.userId);

        const dissolved = await Team.findOneAndUpdate(
            { _id: team._id, status: "active" },
            { status: "inactive", supervisor: null },
            { returnDocument: "after" }
        );

        if (!dissolved) {
            throw new SupervisorTeamError(404, "Team not found.");
        }

        // Invitations to a dissolved team can no longer be accepted
        await Invitation.updateMany(
            { team: team._id, status: "pending" },
            { status: "declined", respondedAt: new Date() }
        );

        await teamNotifier.teamDissolved({ team: dissolved, senderId: req.user.userId });

        return res.status(200).json({
            success: true,
            message: "Team dissolved successfully."
        });

    } catch (error) {
        return sendError(res, error, "Dissolve team");
    }
};
