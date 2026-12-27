import mongoose from "mongoose";
import Team, { MAX_TEAM_SIZE } from "../models/team.model.js";
import Invitation from "../models/invitation.model.js";
import User from "../models/user.model.js";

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
        if (!team.hasMember(req.user.userId) && team.supervisor?._id?.toString() !== req.user.userId && req.user.role !== "supervisor") {
            throw teamError("You do not have permission to view this team.", 403);
        }
        return res.status(200).json({ success: true, team });
    } catch (error) { return next(error); }
};

export const assignSupervisor = async (req, res, next) => {
    try {
        const team = await loadTeamAsLeader(req.params.id, req.user.userId);
        checkId(req.body.supervisorId, "supervisor");
        const supervisor = await User.findOne({ _id: req.body.supervisorId, role: "supervisor", isActive: true });
        if (!supervisor) throw teamError("Active supervisor not found.", 404);
        team.supervisor = supervisor._id;
        await team.save();
        await team.populate("leader members supervisor", USER_FIELDS);
        return res.status(200).json({ success: true, message: "Supervisor assigned successfully.", team });
    } catch (error) { return next(error); }
};

export const inviteMember = async (req, res, next) => {
    try {
        const team = await loadTeamAsLeader(req.params.id, req.user.userId);
        if (team.members.length >= MAX_TEAM_SIZE) throw teamError(`The team is full (${MAX_TEAM_SIZE} members).`, 409);
        const invitee = await User.findOne({ universityId: req.body.universityId, role: "student", isActive: true });
        if (!invitee) throw teamError("No student found with this university ID.", 404);
        if (await activeTeamOf(invitee._id)) throw teamError("This student is already a member of an active team.", 409);
        const invitation = await Invitation.create({ team: team._id, invitee: invitee._id, invitedBy: req.user.userId });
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
        checkId(req.params.id, "team");
        const team = await Team.findOne({ _id: req.params.id, status: "active", members: req.user.userId });
        if (!team) throw teamError("You are not a member of this team.", 404);
        if (team.isLeader(req.user.userId)) {
            if (team.members.length > 1) throw teamError("The team leader cannot leave while the team has other members.", 400);
            team.status = "inactive";
            team.supervisor = null;
            await team.save();
        } else await Team.updateOne({ _id: team._id }, { $pull: { members: req.user.userId } });
        return res.status(200).json({ success: true, message: "You left the team." });
    } catch (error) { return next(error); }
};
