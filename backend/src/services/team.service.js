import mongoose from "mongoose";

import Team from "../models/team.model.js";
import User from "../models/user.model.js";

const createServiceError = (message, statusCode) => Object.assign(new Error(message), { statusCode });

export const createTeamService = ({ TeamModel, UserModel }) => {
    const assignSupervisor = async (teamId, supervisorId) => {
        if (!mongoose.isValidObjectId(teamId)) throw createServiceError("Invalid team ID.", 400);

        const supervisor = await UserModel.findOne({
            _id: supervisorId,
            role: "supervisor",
            isActive: true
        });
        if (!supervisor) throw createServiceError("Authenticated user is not an active supervisor.", 403);

        const assigned = await TeamModel.findOneAndUpdate(
            { _id: teamId, status: "active", supervisor: null },
            { $set: { supervisor: supervisor._id } },
            { returnDocument: "after", runValidators: true }
        );

        if (!assigned) {
            const team = await TeamModel.findById(teamId).select("status supervisor");
            if (!team) throw createServiceError("Team not found.", 404);
            if (team.status !== "active") throw createServiceError("Only active teams can be selected.", 409);
            throw createServiceError("This team already has a supervisor.", 409);
        }

        return assigned;
    };

    const leaveTeam = async (teamId, userId) => {
        if (!mongoose.isValidObjectId(teamId)) throw createServiceError("Invalid team ID.", 400);

        const session = await mongoose.startSession();
        let result;
        try {
            await session.withTransaction(async () => {
                const team = await TeamModel.findOne({
                    _id: teamId,
                    status: "active",
                    members: userId
                }).session(session);

                if (!team) throw createServiceError("You are not a member of this team.", 404);

                const isLeader = team.isLeader(userId);
                if (isLeader && team.members.length > 1) {
                    const remainingMembers = team.members.filter(
                        (member) => member.toString() !== String(userId)
                    );
                    team.leader = remainingMembers[0];
                    team.members = remainingMembers;
                    await team.save({ session });
                    result = { message: "You left the team. Leadership was transferred.", team };
                    return;
                }

                if (isLeader) {
                    team.status = "inactive";
                    team.supervisor = null;
                    await team.save({ session });
                    result = { message: "You left the team.", team };
                    return;
                }

                team.members = team.members.filter(
                    (member) => member.toString() !== String(userId)
                );
                await team.save({ session });
                result = { message: "You left the team.", team };
            });
        } finally {
            await session.endSession();
        }

        return result;
    };

    return { assignSupervisor, leaveTeam };
};

const teamService = createTeamService({ TeamModel: Team, UserModel: User });

export const assignSupervisor = teamService.assignSupervisor;
export const leaveTeam = teamService.leaveTeam;
