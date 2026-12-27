import mongoose from "mongoose";
import Team, { MAX_TEAM_SIZE } from "../models/team.model.js";
import Invitation from "../models/invitation.model.js";

const invitationError = (message, statusCode) => Object.assign(new Error(message), { statusCode });

export const getMyInvitations = async (req, res, next) => {
    try {
        const invitations = await Invitation.find({ invitee: req.user.userId, status: "pending" })
            .sort({ createdAt: -1 }).populate("invitedBy", "fullName email").populate("team", "name status members");
        return res.status(200).json({ success: true, invitations: invitations.filter((item) => item.team?.status === "active") });
    } catch (error) { return next(error); }
};

export const acceptInvitation = async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) throw invitationError("Invalid invitation ID.", 400);
        const invitation = await Invitation.findOneAndUpdate(
            { _id: req.params.id, invitee: req.user.userId, status: "pending" },
            { status: "accepted", respondedAt: new Date() },
            { returnDocument: "after" }
        );
        if (!invitation) throw invitationError("Invitation not found or already answered.", 404);
        if (await Team.exists({ members: req.user.userId, status: "active" })) {
            await Invitation.updateOne({ _id: invitation._id }, { status: "pending", $unset: { respondedAt: 1 } });
            throw invitationError("You are already a member of an active team.", 409);
        }
        const team = await Team.findOneAndUpdate(
            { _id: invitation.team, status: "active", members: { $ne: req.user.userId }, [`members.${MAX_TEAM_SIZE - 1}`]: { $exists: false } },
            { $push: { members: req.user.userId } }, { returnDocument: "after" }
        );
        if (!team) {
            await Invitation.updateOne({ _id: invitation._id }, { status: "pending", $unset: { respondedAt: 1 } });
            throw invitationError("This team is no longer available.", 409);
        }
        return res.status(200).json({ success: true, invitation, team });
    } catch (error) { return next(error); }
};

export const declineInvitation = async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) throw invitationError("Invalid invitation ID.", 400);
        const invitation = await Invitation.findOneAndUpdate(
            { _id: req.params.id, invitee: req.user.userId, status: "pending" },
            { status: "declined", respondedAt: new Date() }, { returnDocument: "after" }
        );
        if (!invitation) throw invitationError("Invitation not found or already answered.", 404);
        return res.status(200).json({ success: true, invitation });
    } catch (error) { return next(error); }
};
