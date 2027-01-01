import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 100
        },

        description: {
            type: String,
            trim: true,
            default: ""
        },

        team: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Team",
            required: true
        },

        assignedTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        dueDate: {
            type: Date,
            default: null
        },

        status: {
            type: String,
            enum: ["open", "in_progress", "completed"],
            default: "open"
        },

        requiresSupervisorReview: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

taskSchema.index({ team: 1, status: 1 });
taskSchema.index({ assignedTo: 1, status: 1 });

const Task = mongoose.model("Task", taskSchema);

export default Task;