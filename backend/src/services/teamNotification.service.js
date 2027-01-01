import { createNotification } from "./notification.service.js";

// Notifications for team and invitation events. A failed notification never undoes
// or fails the team action itself, so every send is wrapped and only logged.
export const createTeamNotifier = ({ notify }) => {
    const send = async (recipients, { sender, type = "general", title, message, teamId }) => {
        const unique = [...new Set(recipients.filter(Boolean).map(String))].filter((id) => id !== String(sender));

        await Promise.all(unique.map(async (recipient) => {
            try {
                await notify({
                    recipient,
                    sender,
                    source: "user",
                    type,
                    title,
                    message,
                    relatedEntity: { model: "Team", id: teamId }
                });
            } catch (error) {
                console.error("Team notification error:", error.message);
            }
        }));
    };

    const others = (team, ...except) => {
        const skip = except.map(String);
        return team.members.map((member) => String(member._id ?? member)).filter((id) => !skip.includes(id));
    };

    const leaderOf = (team) => String(team.leader?._id ?? team.leader);

    return {
        invitationSent: ({ team, inviteeId, senderId }) => send([inviteeId], {
            sender: senderId,
            title: "New team invitation",
            message: `You were invited to join the team "${team.name}".`,
            teamId: team._id
        }),

        invitationAccepted: ({ team, studentId, studentName }) => send(others(team, studentId), {
            sender: studentId,
            type: "team_member_joined",
            title: "New team member",
            message: `${studentName} joined the team "${team.name}".`,
            teamId: team._id
        }),

        invitationDeclined: ({ team, studentId, studentName }) => send([leaderOf(team)], {
            sender: studentId,
            title: "Invitation declined",
            message: `${studentName} declined the invitation to join "${team.name}".`,
            teamId: team._id
        }),

        memberRemoved: ({ team, removedId, senderId }) => send([removedId], {
            sender: senderId,
            type: "team_member_removed",
            title: "Removed from team",
            message: `You were removed from the team "${team.name}".`,
            teamId: team._id
        }),

        memberLeft: ({ team, studentId, studentName }) => send([leaderOf(team)], {
            sender: studentId,
            type: "team_member_removed",
            title: "Member left the team",
            message: `${studentName} left the team "${team.name}".`,
            teamId: team._id
        }),

        addedBySupervisor: ({ team, studentId, studentName, senderId }) => Promise.all([
            send([studentId], {
                sender: senderId,
                type: "team_member_joined",
                title: "Added to a team",
                message: `Your supervisor added you to the team "${team.name}".`,
                teamId: team._id
            }),
            send(others(team, studentId), {
                sender: senderId,
                type: "team_member_joined",
                title: "New team member",
                message: `Your supervisor added ${studentName} to the team "${team.name}".`,
                teamId: team._id
            })
        ]),

        leaderChanged: ({ team, newLeaderId, newLeaderName, senderId }) => Promise.all([
            send([newLeaderId], {
                sender: senderId,
                title: "You are the team leader",
                message: `Your supervisor made you the leader of "${team.name}".`,
                teamId: team._id
            }),
            send(others(team, newLeaderId), {
                sender: senderId,
                title: "New team leader",
                message: `${newLeaderName} is now the leader of "${team.name}".`,
                teamId: team._id
            })
        ]),

        memberMoved: ({ from, to, studentId, studentName, senderId }) => Promise.all([
            send([studentId], {
                sender: senderId,
                type: "team_member_joined",
                title: "Moved to another team",
                message: `Your supervisor moved you from "${from.name}" to "${to.name}".`,
                teamId: to._id
            }),
            send(others(from, studentId), {
                sender: senderId,
                type: "team_member_removed",
                title: "Member moved",
                message: `${studentName} was moved to another team.`,
                teamId: from._id
            }),
            send(others(to, studentId), {
                sender: senderId,
                type: "team_member_joined",
                title: "New team member",
                message: `${studentName} joined the team "${to.name}".`,
                teamId: to._id
            })
        ]),

        teamDissolved: ({ team, senderId }) => send(others(team), {
            sender: senderId,
            title: "Team dissolved",
            message: `Your supervisor dissolved the team "${team.name}". You can now join or create another team.`,
            teamId: team._id
        })
    };
};

export const teamNotifier = createTeamNotifier({ notify: createNotification });
