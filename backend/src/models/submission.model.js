import mongoose from "mongoose";

const submissionSchema = new mongoose.Schema(
    {
        // The task this submission belongs to
        task: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Task",
            required: true
        },

        // The student who submitted the file
        submittedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        // Submission version number
        version: {
            type: Number,
            required: true,
            min: 1
        },

        // Uploaded file information
        file: {
            originalName: {
                type: String,
                required: true,
                trim: true
            },
            storedName: {
                type: String,
                required: true
            },
            path: {
                type: String,
                required: true
            },
            mimeType: {
                type: String,
                required: true
            },
            size: {
                type: Number,
                required: true,
                min: 1
            }
        },

        // Submission review status
        status: {
            type: String,
            enum: [
                "pending_review",
                "approved",
                "revision_requested"
            ],
            default: "pending_review"
        },

        // Supervisor feedback
        feedback: {
            type: String,
            trim: true,
            default: ""
        },

        // Supervisor who reviewed the submission
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        reviewedAt: {
            type: Date,
            default: null
        },

        // Submission date
        submittedAt: {
            type: Date,
            default: Date.now
        },

        // Whether the submission was late
        isLate: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

// Each version must be unique for its task
submissionSchema.index(
    { task: 1, version: 1 },
    { unique: true }
);

// Find submissions belonging to a task
submissionSchema.index({ task: 1, submittedAt: -1 });

// Find submissions belonging to a student
submissionSchema.index({ submittedBy: 1, submittedAt: -1 });

const Submission =
    mongoose.models.Submission ||
    mongoose.model("Submission", submissionSchema);

export default Submission;