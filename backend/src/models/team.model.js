import mongoose from "mongoose";

// The leader counts as one of the members.
export const MAX_TEAM_SIZE = 4;

const teamSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 60
        },

        leader: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        // Set by Projects & Proposals when the supervisor accepts the team's request.
        supervisor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        members: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
            validate: {
                validator: (members) => members.length <= MAX_TEAM_SIZE,
                message: `A team can have at most ${MAX_TEAM_SIZE} members`
            }
        },

        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active"
        }
    },
    {
        timestamps: true
    }
);

// A student can be a member of only one active team. The unique index enforces this
// even when two requests (create / accept) for the same student arrive at the same time.
teamSchema.index(
    { members: 1 },
    {
        unique: true,
        partialFilterExpression: { status: "active" }
    }
);

teamSchema.index({ supervisor: 1, status: 1 });

teamSchema.methods.isLeader = function (userId) {
    return this.leader.toString() === String(userId);
};

teamSchema.methods.hasMember = function (userId) {
    return this.members.some((member) => (member._id || member).toString() === String(userId));
};

teamSchema.methods.isSupervisor = function (userId) {
    if (!this.supervisor) return false;
    return (this.supervisor._id || this.supervisor).toString() === String(userId);
};

const Team = mongoose.model("Team", teamSchema);

export default Team;
