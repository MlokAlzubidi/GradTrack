import mongoose from "mongoose";

import Invitation from "../models/invitation.model.js";
import Team, { MAX_TEAM_SIZE } from "../models/team.model.js";
import User from "../models/user.model.js";

const createServiceError = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const isDuplicateKey = (error) => error?.code === 11000;

export const createInvitationService = ({ InvitationModel, TeamModel, UserModel }) => {
    const createInvitation = async (teamId, inviterId, universityId) => {
        const session = await mongoose.startSession();
        try {
            let invitation;
            await session.withTransaction(async () => {
                const team = await TeamModel.findOne({ _id: teamId, status: "active" }).session(session);
                if (!team) throw createServiceError("Team not found.", 404);
                if (!team.isLeader(inviterId)) throw createServiceError("Only the team leader can invite members.", 403);
                if (team.members.length >= MAX_TEAM_SIZE) throw createServiceError(`The team is full (${MAX_TEAM_SIZE} members).`, 409);

                const invitee = await UserModel.findOne({
                    universityId,
                    role: "student",
                    isActive: true
                }).session(session);
                if (!invitee) throw createServiceError("No active student found with this university ID.", 404);
                if (await TeamModel.exists({ members: invitee._id, status: "active" }).session(session)) {
                    throw createServiceError("This student is already a member of an active team.", 409);
                }

                try {
                    invitation = await InvitationModel.create([{
                        team: team._id,
                        invitee: invitee._id,
                        invitedBy: inviterId
                    }], { session }).then(([created]) => created);
                } catch (error) {
                    if (isDuplicateKey(error)) {
                        throw createServiceError("A pending invitation already exists for this student.", 409);
                    }
                    throw error;
                }
            });
            return invitation;
        } finally {
            await session.endSession();
        }
    };

    const getMyInvitations = async (userId) => {
        const invitations = await InvitationModel.find({ invitee: userId, status: "pending" })
            .sort({ createdAt: -1 })
            .populate("invitedBy", "fullName email")
            .populate("team", "name status members");

        return invitations.filter((invitation) => invitation.team?.status === "active");
    };

    const acceptInvitation = async (invitationId, userId) => {
        if (!mongoose.isValidObjectId(invitationId)) throw createServiceError("Invalid invitation ID.", 400);

        const session = await mongoose.startSession();
        let invitation;
        let team;
        try {
            await session.withTransaction(async () => {
                invitation = await InvitationModel.findOne({
                    _id: invitationId,
                    invitee: userId,
                    status: "pending"
                }).session(session);
                if (!invitation) throw createServiceError("Invitation not found or already answered.", 404);

                if (await TeamModel.exists({ members: userId, status: "active" }).session(session)) {
                    throw createServiceError("You are already a member of an active team.", 409);
                }

                team = await TeamModel.findOneAndUpdate(
                    {
                        _id: invitation.team,
                        status: "active",
                        members: { $ne: userId },
                        [`members.${MAX_TEAM_SIZE - 1}`]: { $exists: false }
                    },
                    { $push: { members: userId } },
                    { returnDocument: "after" }
                ).session(session);

                if (!team) throw createServiceError("This team is no longer available.", 409);

                invitation.status = "accepted";
                invitation.respondedAt = new Date();
                await invitation.save({ session });
            });
        } catch (error) {
            if (isDuplicateKey(error)) {
                throw createServiceError("The invitation could not be accepted because the team membership changed.", 409);
            }
            throw error;
        } finally {
            await session.endSession();
        }

        return { invitation, team };
    };

    const declineInvitation = async (invitationId, userId) => {
        if (!mongoose.isValidObjectId(invitationId)) throw createServiceError("Invalid invitation ID.", 400);

        const invitation = await InvitationModel.findOneAndUpdate(
            { _id: invitationId, invitee: userId, status: "pending" },
            { $set: { status: "declined", respondedAt: new Date() } },
            { returnDocument: "after" }
        );
        if (!invitation) throw createServiceError("Invitation not found or already answered.", 404);
        return invitation;
    };

    return { createInvitation, getMyInvitations, acceptInvitation, declineInvitation };
};

const invitationService = createInvitationService({
    InvitationModel: Invitation,
    TeamModel: Team,
    UserModel: User
});

export const createInvitation = invitationService.createInvitation;
export const getMyInvitations = invitationService.getMyInvitations;
export const acceptInvitation = invitationService.acceptInvitation;
export const declineInvitation = invitationService.declineInvitation;
