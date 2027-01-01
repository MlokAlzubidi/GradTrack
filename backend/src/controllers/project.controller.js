
import mongoose from "mongoose";
import Project from "../models/project.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.model.js";
import { createNotification } from "../services/notification.service.js";

class ProjectError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

const sendError = (res, error) => {
    if (error instanceof ProjectError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    if (error.code === 11000) {
        return res.status(409).json({
            success: false,
            message: "This team already has a project."
        });
    }

    if (error instanceof mongoose.Error.CastError) {
        return res.status(400).json({
            success: false,
            message: "Invalid ID."
        });
    }

    console.error("Project error:", error.message);

    return res.status(500).json({
        success: false,
        message: "Something went wrong."
    });
};

const getLeaderTeam = async (userId) => {
    const team = await Team.findOne({
        members: userId,
        status: "active"
    });

    if (!team) {
        throw new ProjectError(404, "You are not in an active team.");
    }

    if (!team.isLeader(userId)) {
        throw new ProjectError(
            403,
            "Only the team leader can perform this action."
        );
    }

    return team;
};

const notify = async (data) => {
    try {
        await createNotification(data);
    } catch (error) {
        console.error("Notification error:", error.message);
    }
};

// Register a project for the team
export const createProject = async (req, res) => {
    try {
        const team = await getLeaderTeam(req.user.userId);

        const project = await Project.create({
            team: team._id,
            title: req.body.title,
            domain: req.body.domain || "",
            description: req.body.description || "",
            createdBy: req.user.userId
        });

        return res.status(201).json({
            success: true,
            message: "Project created successfully.",
            project
        });
    } catch (error) {
        return sendError(res, error);
    }
};

// View the current team's project
export const getMyProject = async (req, res) => {
    try {
        const team = await Team.findOne({
            members: req.user.userId,
            status: "active"
        });

        if (!team) {
            throw new ProjectError(404, "You are not in an active team.");
        }

        const project = await Project.findOne({
            team: team._id
        })
            .populate("team")
            .populate("createdBy", "fullName email")
            .populate("supervisor", "fullName email staffId");

        return res.status(200).json({
            success: true,
            project
        });
    } catch (error) {
        return sendError(res, error);
    }
};

// Update project information (team leader only)
export const updateProject = async (req, res) => {
    try {
        const team = await getLeaderTeam(req.user.userId);

        const project = await Project.findOne({
            team: team._id
        });

        if (!project) {
            throw new ProjectError(404, "Project not found.");
        }

        if (req.body.title !== undefined) {
            project.title = req.body.title;
        }

        if (req.body.domain !== undefined) {
            project.domain = req.body.domain;
        }

        if (req.body.description !== undefined) {
            project.description = req.body.description;
        }

        await project.save();

        return res.status(200).json({
            success: true,
            message: "Project updated successfully.",
            project
        });
    } catch (error) {
        return sendError(res, error);
    }
};

// Request supervisor assignment (team leader only)
export const requestSupervisor = async (req, res) => {
    try {
        const team = await getLeaderTeam(req.user.userId);

        const project = await Project.findOne({
            team: team._id
        });

        if (!project) {
            throw new ProjectError(404, "Project not found.");
        }

        if (
            project.supervisorRequestStatus === "pending" ||
            project.supervisorRequestStatus === "accepted"
        ) {
            throw new ProjectError(
                409,
                "A supervisor request is already pending or accepted."
            );
        }

        if (!mongoose.isValidObjectId(req.body.supervisorId)) {
            throw new ProjectError(400, "Invalid supervisor ID.");
        }

        const supervisor = await User.findOne({
            _id: req.body.supervisorId,
            role: "supervisor",
            isActive: true,
            acceptingSupervision: true
        });

        if (!supervisor) {
            throw new ProjectError(
                404,
                "Supervisor not found or not accepting requests."
            );
        }

        project.supervisor = supervisor._id;
        project.supervisorRequestStatus = "pending";

        await project.save();

        await notify({
            recipient: supervisor._id,
            sender: req.user.userId,
            source: "user",
            type: "project_supervisor_requested",
            title: "New supervision request",
            message: `A team has requested you to supervise the project "${project.title}".`,
            relatedEntity: { model: "Project", id: project._id }
        });

        return res.status(200).json({
            success: true,
            message: "Supervisor request sent successfully.",
            project
        });
    } catch (error) {
        return sendError(res, error);
    }
};

// View pending supervision requests (supervisor only)
export const getSupervisorRequests = async (req, res) => {
    try {
        const projects = await Project.find({
            supervisor: req.user.userId,
            supervisorRequestStatus: "pending"
        })
            .populate("team")
            .populate("createdBy", "fullName email")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: projects.length,
            requests: projects
        });
    } catch (error) {
        return sendError(res, error);
    }
};

// List active projects assigned to the current supervisor.
export const getSupervisedProjects = async (req, res) => {
    try {
        const projects = await Project.find({
            supervisor: req.user.userId,
            supervisorRequestStatus: "accepted"
        })
            .populate({
                path: "team",
                match: { status: "active" },
                populate: [
                    { path: "leader", select: "fullName universityId" },
                    { path: "members", select: "fullName universityId" }
                ]
            })
            .sort({ updatedAt: -1 });

        return res.status(200).json({ success: true, projects: projects.filter((project) => project.team) });
    } catch (error) {
        return sendError(res, error);
    }
};

// Supervisor accepts or rejects a request
export const respondToSupervisorRequest = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        if (!["accepted", "rejected"].includes(req.body.decision)) {
            throw new ProjectError(
                400,
                "Decision must be accepted or rejected."
            );
        }

        if (!mongoose.isValidObjectId(req.params.projectId)) {
            throw new ProjectError(400, "Invalid project ID.");
        }

        let project;
        let team;
        await session.withTransaction(async () => {
            project = await Project.findOne({
                _id: req.params.projectId,
                supervisor: req.user.userId,
                supervisorRequestStatus: "pending"
            }).session(session);
            if (!project) throw new ProjectError(404, "Pending request not found.");
            team = await Team.findOne({ _id: project.team, status: "active" }).session(session);
            if (!team) throw new ProjectError(409, "The project team is no longer active.");

            project.supervisorRequestStatus = req.body.decision;
            if (req.body.decision === "rejected") project.supervisor = null;
            await project.save({ session });

            team.supervisor = req.body.decision === "accepted" ? req.user.userId : null;
            await team.save({ session });
        });

        if (team) {
            await Promise.all(team.members.map((recipient) => notify({
                recipient,
                sender: req.user.userId,
                source: "user",
                type: "project_supervisor_decided",
                title: "Supervisor request update",
                message: `The supervisor has ${req.body.decision} your request for "${project.title}".`,
                relatedEntity: { model: "Project", id: project._id }
            })));
        }

        return res.status(200).json({
            success: true,
            message: `Supervisor request ${req.body.decision}.`,
            project
        });
    } catch (error) {
        return sendError(res, error);
    } finally {
        await session.endSession();
    }
};
