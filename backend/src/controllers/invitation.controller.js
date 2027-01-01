
import mongoose from "mongoose";
import Team, { MAX_TEAM_SIZE } from "../models/team.model.js";
import Invitation from "../models/invitation.model.js";
import User from "../models/user.model.js";
import { teamNotifier } from "../services/teamNotification.service.js";

const USER_FIELDS = "fullName email universityId role";
const DUPLICATE_KEY = 11000;

// An expected failure with the status code to send back
class InvitationError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

const sendError = (res, error, context) => {
    if (error instanceof InvitationError) {
        return res.status(error.statusCode).json({ success: false, message: error.message });
    }

    console.error(`${context} error:`, error.message);

    return res.status(500).json({ success: false, message: `Failed to ${context.toLowerCase()}.` });
};

const checkId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new InvitationError(400, "Invalid invitation ID.");
    }
};

// Get the current student's pending invitations
export const getMyInvitations = async (req, res) => {
    try {
        const invitations = await Invitation.find({ invitee: req.user.userId, status: "pending" })
            .sort({ createdAt: -1 })
            .populate("invitedBy", "fullName email")
            .populate("team", "name status members");

        // Invitations to teams that are no longer active cannot be accepted, so they are not shown
        const open = invitations.filter((invitation) => invitation.team && invitation.team.status === "active");

        return res.status(200).json({
            success: true,
            message: "Invitations retrieved successfully.",
            invitations: open
        });

    } catch (error) {
        return sendError(res, error, "Retrieve invitations");
    }
};

// Accept an invitation and join the team
export const acceptInvitation = async (req, res) => {
    try {
        const { userId } = req.user;
        checkId(req.params.id);

        // 1. Claim the invitation first so a double tap cannot accept it twice
        const invitation = await Invitation.findOneAndUpdate(
            { _id: req.params.id, invitee: userId, status: "pending" },
            { status: "accepted", respondedAt: new Date() },
            { returnDocument: "after" }
        );

        if (!invitation) {
            throw new InvitationError(404, "Invitation not found or already answered.");
        }

        const reopen = () => Invitation.updateOne(
            { _id: invitation._id, status: "accepted" },
            { status: "pending", $unset: { respondedAt: 1 } }
        );

        let team;

        try {
            // 2. A student can be in only one active team
            if (await Team.exists({ members: userId, status: "active" })) {
                throw new InvitationError(409, "You are already a member of an active team.");
            }

            // 3. Join only if the team is still active and has a free seat. The condition and the
            //    push run as one atomic operation, so students accepting at once cannot overfill it.
            team = await Team.findOneAndUpdate(
                {
                    _id: invitation.team,
                    status: "active",
                    members: { $ne: userId },
                    [`members.${MAX_TEAM_SIZE - 1}`]: { $exists: false }
                },
                { $push: { members: userId } },
                { returnDocument: "after" }
            );

            if (!team) {
                const current = await Team.findById(invitation.team);

                if (!current || current.status !== "active") {
                    throw new InvitationError(409, "This team is no longer active.");
                }

                throw new InvitationError(409, `This team is already full (${MAX_TEAM_SIZE} members).`);
            }

        } catch (error) {
            // 4. Joining failed: put the invitation back so it is not lost
            await reopen();

            // The unique index on active members rejects a second team joined at the same moment
            if (error.code === DUPLICATE_KEY) {
                throw new InvitationError(409, "You are already a member of an active team.");
            }

            throw error;
        }

        await team.populate("leader members", USER_FIELDS);

        const joined = team.members.find((member) => String(member._id) === String(userId));
        await teamNotifier.invitationAccepted({ team, studentId: userId, studentName: joined?.fullName || "A student" });

        return res.status(200).json({
            success: true,
            message: "You joined the team.",
            invitation,
            team
        });

    } catch (error) {
        return sendError(res, error, "Accept invitation");
    }
};

// Decline an invitation
export const declineInvitation = async (req, res) => {
    try {
        checkId(req.params.id);

        const invitation = await Invitation.findOneAndUpdate(
            { _id: req.params.id, invitee: req.user.userId, status: "pending" },
            { status: "declined", respondedAt: new Date() },
            { returnDocument: "after" }
        );

        if (!invitation) {
            throw new InvitationError(404, "Invitation not found or already answered.");
        }

        const [team, student] = await Promise.all([
            Team.findById(invitation.team, "name leader"),
            User.findById(req.user.userId, "fullName")
        ]);

        if (team) {
            await teamNotifier.invitationDeclined({ team, studentId: req.user.userId, studentName: student?.fullName || "A student" });
        }

        return res.status(200).json({
            success: true,
            message: "Invitation declined.",
            invitation
        });

    } catch (error) {
        return sendError(res, error, "Decline invitation");
    }
};
