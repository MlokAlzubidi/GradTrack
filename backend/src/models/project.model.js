import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
    {
        team: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Team",
            required: true,
            unique: true
        },

        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 150
        },

        domain: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },

        description: {
            type: String,
            trim: true,
            maxlength: 3000,
            default: ""
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        supervisor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        supervisorRequestStatus: {
            type: String,
            enum: ["not_requested", "pending", "accepted", "rejected"],
            default: "not_requested"
        }
    },
    {
        timestamps: true
    }
);

const Project = mongoose.model("Project", projectSchema);

export default Project;
