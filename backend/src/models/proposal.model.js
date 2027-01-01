
import mongoose from "mongoose";

const proposalSchema = new mongoose.Schema(
    {
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            required: true
        },

        version: {
            type: Number,
            required: true,
            min: 1
        },

        file: {
            originalName: {
                type: String,
                required: true,
                trim: true
            },

            fileName: {
                type: String,
                required: true
            },

            filePath: {
                type: String,
                required: true
            },

            mimeType: {
                type: String,
                default: "application/octet-stream"
            },

            size: {
                type: Number,
                required: true,
                min: 1
            }
        },

        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        notes: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: ""
        },

        status: {
            type: String,
            enum: ["pending", "accepted", "revision_requested"],
            default: "pending"
        },

        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        reviewComment: {
            type: String,
            trim: true,
            default: ""
        },

        reviewedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Prevent duplicate versions within the same project.
proposalSchema.index(
    { project: 1, version: 1 },
    { unique: true }
);

// Improve retrieval of proposal versions.
proposalSchema.index(
    { project: 1, version: -1 }
);

const Proposal = mongoose.model("Proposal", proposalSchema);

export default Proposal;
