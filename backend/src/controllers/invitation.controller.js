import {
    getMyInvitations as getMyInvitationsService,
    acceptInvitation as acceptInvitationService,
    declineInvitation as declineInvitationService
} from "../services/invitation.service.js";

export const getMyInvitations = async (req, res, next) => {
    try {
        const invitations = await getMyInvitationsService(req.user.userId);
        return res.status(200).json({ success: true, invitations: invitations.filter((item) => item.team?.status === "active") });
    } catch (error) { return next(error); }
};

export const acceptInvitation = async (req, res, next) => {
    try {
        const result = await acceptInvitationService(req.params.id, req.user.userId);
        return res.status(200).json({ success: true, invitation: result.invitation, team: result.team });
    } catch (error) { return next(error); }
};

export const declineInvitation = async (req, res, next) => {
    try {
        const invitation = await declineInvitationService(req.params.id, req.user.userId);
        return res.status(200).json({ success: true, invitation });
    } catch (error) { return next(error); }
};
