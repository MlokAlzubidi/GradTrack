
import fs from "fs/promises";
import { access } from "node:fs/promises";
import mongoose from "mongoose";

import Project from "../models/project.model.js";
import Proposal from "../models/proposal.model.js";
import Team from "../models/team.model.js";
import { createNotification } from "../services/notification.service.js";

class ProposalError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

const sendError = (res, error) => {
    if (error instanceof ProposalError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    if (error.code === 11000) {
        return res.status(409).json({
            success: false,
            message: "This proposal version already exists."
        });
    }

    if (error instanceof mongoose.Error.CastError) {
        return res.status(400).json({
            success: false,
            message: "Invalid ID."
        });
    }

    console.error("Proposal error:", error.message);

    return res.status(500).json({
        success: false,
        message: "Something went wrong."
    });
};

const getTeamAndProject = async (userId) => {
    const team = await Team.findOne({
        members: userId,
        status: "active"
    });

    if (!team) {
        throw new ProposalError(404, "You are not in an active team.");
    }

    const project = await Project.findOne({
        team: team._id
    });

    if (!project) {
        throw new ProposalError(404, "Project not found.");
    }

    return { team, project };
};

const notify = async (notificationData) => {
    try {
        await createNotification(notificationData);
    } catch (error) {
        console.error("Notification error:", error.message);
    }
};

const safeProposal = (proposal) => {
    const value = proposal?.toObject ? proposal.toObject() : { ...proposal };
    if (value.file) delete value.file.filePath;
    return value;
};

// Upload a new proposal version (team leader only)
export const uploadProposal = async (req, res) => {
    let uploadedFilePath = null;

    try {
        const { team, project } = await getTeamAndProject(
            req.user.userId
        );

        if (!team.isLeader(req.user.userId)) {
            throw new ProposalError(
                403,
                "Only the team leader can upload proposals."
            );
        }

        if (!req.file) {
            throw new ProposalError(
                400,
                "Please upload a proposal file."
            );
        }

        uploadedFilePath = req.file.path;

        const latest = await Proposal.findOne({
            project: project._id
        }).sort({ version: -1 });

        if (latest && latest.status !== "revision_requested") {
            throw new ProposalError(
                409,
                "A new version can only be uploaded after revisions are requested."
            );
        }

        const version = latest ? latest.version + 1 : 1;

        const proposal = await Proposal.create({
            project: project._id,
            version,
            file: {
                originalName: req.file.originalname,
                fileName: req.file.filename,
                filePath: req.file.path,
                mimeType: req.file.mimetype,
                size: req.file.size
            },
            uploadedBy: req.user.userId,
            notes: String(req.body.notes || "").trim()
        });

        uploadedFilePath = null;

        if (
            project.supervisor &&
            project.supervisorRequestStatus === "accepted"
        ) {
            await notify({
                recipient: project.supervisor,
                sender: req.user.userId,
                source: "user",
                type: "proposal_uploaded",
                title: "New proposal uploaded",
                message: `A new proposal version (${version}) was uploaded for "${project.title}".`,
                relatedEntity: { model: "Proposal", id: proposal._id }
            });
        }

        return res.status(201).json({
            success: true,
            message: "Proposal uploaded successfully.",
            proposal: safeProposal(proposal)
        });

    } catch (error) {
        if (uploadedFilePath) {
            await fs.unlink(uploadedFilePath).catch(() => {});
        }

        return sendError(res, error);
    }
};

// View all proposal versions (team members and assigned supervisor)
export const getProposalVersions = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.projectId)) {
            throw new ProposalError(400, "Invalid project ID.");
        }

        const project = await Project.findById(req.params.projectId);

        if (!project) {
            throw new ProposalError(404, "Project not found.");
        }

        const team = await Team.findById(project.team);

        if (!team || team.status !== "active") {
            throw new ProposalError(404, "Active team not found.");
        }

        const isMember = team.hasMember(req.user.userId);

        const isSupervisor =
            project.supervisor?.toString() === req.user.userId &&
            team.supervisor?.toString() === req.user.userId &&
            project.supervisorRequestStatus === "accepted";

        if (!isMember && !isSupervisor) {
            throw new ProposalError(
                403,
                "You cannot view these proposals."
            );
        }

        const proposals = await Proposal.find({
            project: project._id
        })
            .populate("uploadedBy", "fullName")
            .populate("reviewedBy", "fullName")
            .sort({ version: -1 });

        return res.status(200).json({
            success: true,
            proposals: proposals.map(safeProposal)
        });

    } catch (error) {
        return sendError(res, error);
    }
};

// Supervisor reviews a proposal
export const reviewProposal = async (req, res) => {
    try {
        const { decision, comment = "" } = req.body;

        if (!["accepted", "revision_requested"].includes(decision)) {
            throw new ProposalError(400, "Invalid review decision.");
        }

        if (typeof comment !== "string") {
            throw new ProposalError(400, "Invalid review comment.");
        }

        if (!mongoose.isValidObjectId(req.params.proposalId)) {
            throw new ProposalError(400, "Invalid proposal ID.");
        }

        const proposal = await Proposal.findById(
            req.params.proposalId
        );

        if (!proposal) {
            throw new ProposalError(404, "Proposal not found.");
        }

        const project = await Project.findById(proposal.project);
        const team = project ? await Team.findById(project.team) : null;

        if (
            !project ||
            !team ||
            team.status !== "active" ||
            team.supervisor?.toString() !== req.user.userId ||
            project.supervisor?.toString() !== req.user.userId ||
            project.supervisorRequestStatus !== "accepted"
        ) {
            throw new ProposalError(
                403,
                "You are not assigned to this project."
            );
        }

        if (proposal.status !== "pending") {
            throw new ProposalError(
                409,
                "This proposal has already been reviewed."
            );
        }

        proposal.status = decision;
        proposal.reviewedBy = req.user.userId;
        proposal.reviewComment = comment.trim();
        proposal.reviewedAt = new Date();

        await proposal.save();

        if (team) {
            await notify({
                recipient: team.leader,
                sender: req.user.userId,
                source: "user",
                type: "proposal_reviewed",
                title: "Proposal review update",
                message: `Your proposal version ${proposal.version} was ${decision}. ${comment.trim()}`,
                relatedEntity: { model: "Proposal", id: proposal._id }
            });
        }

        return res.status(200).json({
            success: true,
            message: "Proposal reviewed successfully.",
            proposal: safeProposal(proposal)
        });

    } catch (error) {
        return sendError(res, error);
    }
};

// Download a proposal only for its active team members or accepted supervisor.
export const downloadProposalFile = async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.projectId) || !mongoose.isValidObjectId(req.params.proposalId)) {
            throw new ProposalError(400, "Invalid ID.");
        }
        const project = await Project.findById(req.params.projectId);
        const proposal = await Proposal.findOne({ _id: req.params.proposalId, project: req.params.projectId });
        if (!project || !proposal) throw new ProposalError(404, "Proposal not found.");
        const team = await Team.findById(project.team);
        const isMember = team?.status === "active" && team.hasMember(req.user.userId);
        const isSupervisor = team?.status === "active" && team.supervisor?.toString() === req.user.userId && project.supervisor?.toString() === req.user.userId && project.supervisorRequestStatus === "accepted";
        if (!isMember && !isSupervisor) throw new ProposalError(403, "You cannot download this proposal.");
        if (!proposal.file?.filePath) throw new ProposalError(404, "Proposal file not found.");
        await access(proposal.file.filePath);
        return res.download(proposal.file.filePath, proposal.file.originalName || proposal.file.fileName);
    } catch (error) {
        if (error instanceof ProposalError || error instanceof mongoose.Error.CastError) return sendError(res, error);
        if (error.code === "ENOENT") return res.status(404).json({ success: false, message: "Proposal file not found." });
        return next(error);
    }
};
