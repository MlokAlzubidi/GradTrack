
import mongoose from "mongoose";
import Team, { MAX_TEAM_SIZE } from "../models/team.model.js";
import Invitation from "../models/invitation.model.js";
import User from "../models/user.model.js";
import { teamNotifier } from "../services/teamNotification.service.js";

const USER_FIELDS = "fullName email universityId staffId role";
const DUPLICATE_KEY = 11000;

class TeamError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

const sendError = (res, error, context, duplicateMessage) => {
    if (error instanceof TeamError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    if (error.code === DUPLICATE_KEY && duplicateMessage) {
        return res.status(409).json({
            success: false,
            message: duplicateMessage
        });
    }

    console.error(`${context} error:`, error.message);

    return res.status(500).json({
        success: false,
        message: `Failed to ${context.toLowerCase()}.`
    });
};

const checkId = (id, label) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new TeamError(400, `Invalid ${label} ID.`);
    }
};

const findActiveTeamOf = (userId) =>
    Team.findOne({ members: userId, status: "active" });

const loadTeamAsLeader = async (teamId, userId) => {
    checkId(teamId, "team");

    const team = await Team.findOne({
        _id: teamId,
        status: "active"
    });

    if (!team) {
        throw new TeamError(404, "Team not found.");
    }

    if (!team.isLeader(userId)) {
        throw new TeamError(403, "Only the team leader can manage the team.");
    }

    return team;
};

// Create team
export const createTeam = async (req, res) => {
    try {
        const { userId } = req.user;

        if (await findActiveTeamOf(userId)) {
            throw new TeamError(409, "You are already a member of an active team.");
        }

        const team = await Team.create({
            name: req.body.name,
            leader: userId,
            members: [userId]
        });

        await team.populate("leader members", USER_FIELDS);

        return res.status(201).json({
            success: true,
            message: "Team created successfully.",
            team
        });
    } catch (error) {
        return sendError(
            res,
            error,
            "Create team",
            "You are already a member of an active team."
        );
    }
};

// Get my team
export const getMyTeam = async (req, res) => {
    try {
        const team = await findActiveTeamOf(req.user.userId)
            .populate("leader members supervisor", USER_FIELDS);

        return res.status(200).json({
            success: true,
            message: team
                ? "Team retrieved successfully."
                : "You are not in a team yet.",
            team
        });
    } catch (error) {
        return sendError(res, error, "Retrieve team");
    }
};

// Get team
export const getTeam = async (req, res) => {
    try {
        checkId(req.params.id, "team");

        const team = await Team.findById(req.params.id)
            .populate("leader members supervisor", USER_FIELDS);

        if (!team) {
            throw new TeamError(404, "Team not found.");
        }

        const canView =
            team.hasMember(req.user.userId) ||
            team.isSupervisor(req.user.userId);

        if (!canView) {
            throw new TeamError(403, "You do not have permission to view this team.");
        }

        return res.status(200).json({
            success: true,
            message: "Team retrieved successfully.",
            team
        });
    } catch (error) {
        return sendError(res, error, "Retrieve team");
    }
};

// Invite member
export const inviteMember = async (req, res) => {
    try {
        const { userId } = req.user;
        const team = await loadTeamAsLeader(req.params.id, userId);

        if (team.members.length >= MAX_TEAM_SIZE) {
            throw new TeamError(409, `The team is full (${MAX_TEAM_SIZE} members).`);
        }

        const invitee = await User.findOne({
            universityId: req.body.universityId,
            role: "student"
        });

        if (!invitee || !invitee.isActive) {
            throw new TeamError(404, "No student found with this university ID.");
        }

        if (invitee._id.toString() === userId) {
            throw new TeamError(400, "You are already in this team.");
        }

        if (await findActiveTeamOf(invitee._id)) {
            throw new TeamError(409, "This student is already a member of an active team.");
        }

        const invitation = await Invitation.create({
            team: team._id,
            invitee: invitee._id,
            invitedBy: userId
        });

        await teamNotifier.invitationSent({
            team,
            inviteeId: invitee._id,
            senderId: userId
        });

        return res.status(201).json({
            success: true,
            message: "Invitation sent successfully.",
            invitation
        });
    } catch (error) {
        return sendError(
            res,
            error,
            "Send invitation",
            "This student already has a pending invitation to your team."
        );
    }
};

// Get team invitations
export const getTeamInvitations = async (req, res) => {
    try {
        const team = await loadTeamAsLeader(req.params.id, req.user.userId);

        const invitations = await Invitation.find({
            team: team._id,
            status: "pending"
        })
            .sort({ createdAt: -1 })
            .populate("invitee", "fullName universityId");

        return res.status(200).json({
            success: true,
            message: "Invitations retrieved successfully.",
            invitations
        });
    } catch (error) {
        return sendError(res, error, "Retrieve invitations");
    }
};

// Remove member
export const removeMember = async (req, res) => {
    try {
        const team = await loadTeamAsLeader(req.params.id, req.user.userId);
        checkId(req.params.userId, "user");

        if (team.isLeader(req.params.userId)) {
            throw new TeamError(400, "The team leader cannot be removed from the team.");
        }

        const updated = await Team.findOneAndUpdate(
            {
                _id: team._id,
                status: "active",
                members: req.params.userId
            },
            {
                $pull: { members: req.params.userId }
            },
            {
                returnDocument: "after"
            }
        ).populate("leader members supervisor", USER_FIELDS);

        if (!updated) {
            throw new TeamError(404, "This student is not a member of the team.");
        }

        await teamNotifier.memberRemoved({
            team: updated,
            removedId: req.params.userId,
            senderId: req.user.userId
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

// Leave team
export const leaveTeam = async (req, res) => {
    try {
        const { userId } = req.user;
        checkId(req.params.id, "team");

        const team = await Team.findOne({
            _id: req.params.id,
            status: "active",
            members: userId
        });

        if (!team) {
            throw new TeamError(404, "You are not a member of this team.");
        }

        if (team.isLeader(userId)) {
            if (team.members.length > 1) {
                throw new TeamError(
                    400,
                    "The team leader cannot leave while the team has other members. Remove them first."
                );
            }

            team.status = "inactive";
            team.supervisor = null;
            await team.save();
        } else {
            await Team.updateOne(
                { _id: team._id },
                { $pull: { members: userId } }
            );

            const student = await User.findById(userId, "fullName");

            await teamNotifier.memberLeft({
                team,
                studentId: userId,
                studentName: student?.fullName || "A member"
            });
        }

        return res.status(200).json({
            success: true,
            message: "You left the team."
        });
    } catch (error) {
        return sendError(res, error, "Leave team");
    }
};
