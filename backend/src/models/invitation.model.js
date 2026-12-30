import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema(
    {
        team: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Team",
            required: true
        },

        invitee: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        invitedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        status: {
            type: String,
            enum: ["pending", "accepted", "declined"],
            default: "pending"
        },

        respondedAt: Date
    },
    {
        timestamps: true
    }
);

// A team can have only one pending invitation for the same student.
invitationSchema.index(
    { team: 1, invitee: 1 },
    {
        unique: true,
        partialFilterExpression: { status: "pending" }
    }
);

invitationSchema.index({ invitee: 1, status: 1 });

const Invitation = mongoose.model("Invitation", invitationSchema);

export default Invitation;
