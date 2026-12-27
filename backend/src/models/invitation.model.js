import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema({
    team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true },
    invitee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["pending", "accepted", "declined"], default: "pending" },
    respondedAt: Date
}, { timestamps: true });

invitationSchema.index({ team: 1, invitee: 1 }, {
    unique: true,
    partialFilterExpression: { status: "pending" }
});
invitationSchema.index({ invitee: 1, status: 1 });

export default mongoose.model("Invitation", invitationSchema);
