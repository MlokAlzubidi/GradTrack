import mongoose from "mongoose";
import Team from "../models/team.model.js";
import { assignSupervisor as assignSupervisorService, leaveTeam as leaveTeamService } from "../services/team.service.js";
import { createInvitation } from "../services/invitation.service.js";

const USER_FIELDS = "fullName email universityId staffId role";
const teamError = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const checkId = (id, label) => {
    if (!mongoose.isValidObjectId(id)) throw teamError(`Invalid ${label} ID.`, 400);
};
const activeTeamOf = (userId) => Team.findOne({ members: userId, status: "active" });
const loadTeamAsLeader = async (teamId, userId) => {
    checkId(teamId, "team");
    const team = await Team.findOne({ _id: teamId, status: "active" });
    if (!team) throw teamError("Team not found.", 404);
    if (!team.isLeader(userId)) throw teamError("Only the team leader can manage the team.", 403);
    return team;
};

export const createTeam = async (req, res, next) => {
    try {
        if (await activeTeamOf(req.user.userId)) throw teamError("You are already a member of an active team.", 409);
        const team = await Team.create({ name: req.body.name, leader: req.user.userId, members: [req.user.userId] });
        await team.populate("leader members", USER_FIELDS);
        return res.status(201).json({ success: true, message: "Team created successfully.", team });
    } catch (error) { return next(error); }
};

export const getMyTeam = async (req, res, next) => {
    try {
        const team = await activeTeamOf(req.user.userId).populate("leader members supervisor", USER_FIELDS);
        return res.status(200).json({ success: true, team });
    } catch (error) { return next(error); }
};

export const getTeam = async (req, res, next) => {
    try {
        checkId(req.params.id, "team");
        const team = await Team.findById(req.params.id).populate("leader members supervisor", USER_FIELDS);
        if (!team) throw teamError("Team not found.", 404);
        const isAssignedSupervisor = req.user.role === "supervisor" &&
            team.supervisor?._id?.toString() === req.user.userId;
        if (!team.hasMember(req.user.userId) && !isAssignedSupervisor) {
            throw teamError("You do not have permission to view this team.", 403);
        }
        return res.status(200).json({ success: true, team });
    } catch (error) { return next(error); }
};

export const assignSupervisor = async (req, res, next) => {
    try {
        const team = await assignSupervisorService(req.params.id, req.user.userId);
        await team.populate("leader members supervisor", USER_FIELDS);
        return res.status(200).json({ success: true, message: "Supervisor selected successfully.", team });
    } catch (error) { return next(error); }
};

export const inviteMember = async (req, res, next) => {
    try {
        const invitation = await createInvitation(req.params.id, req.user.userId, req.body.universityId);
        return res.status(201).json({ success: true, message: "Invitation sent successfully.", invitation });
    } catch (error) { return next(error); }
};

export const removeMember = async (req, res, next) => {
    try {
        const team = await loadTeamAsLeader(req.params.id, req.user.userId);
        checkId(req.params.userId, "user");
        if (team.isLeader(req.params.userId)) throw teamError("The team leader cannot be removed from the team.", 400);
        const updated = await Team.findOneAndUpdate(
            { _id: team._id, status: "active", members: req.params.userId },
            { $pull: { members: req.params.userId } },
            { returnDocument: "after" }
        ).populate("leader members supervisor", USER_FIELDS);
        if (!updated) throw teamError("This student is not a member of the team.", 404);
        return res.status(200).json({ success: true, team: updated });
    } catch (error) { return next(error); }
};

export const leaveTeam = async (req, res, next) => {
    try {
        const result = await leaveTeamService(req.params.id, req.user.userId);
        return res.status(200).json({ success: true, message: result.message, team: result.team });
    } catch (error) { return next(error); }
};
