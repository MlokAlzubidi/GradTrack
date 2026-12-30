import express from "express";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import helmet from "helmet";
import cors from "cors";
import notificationRoutes from "./routes/notification.routes.js";
import deviceTokenRoutes from "./routes/deviceToken.routes.js";
import taskRoutes from "./routes/task.routes.js";
import submissionRoutes from "./routes/submission.routes.js";
import teamRoutes from "./routes/team.routes.js";
import invitationRoutes from "./routes/invitation.routes.js";
import projectRoutes from "./routes/project.routes.js";
import proposalRoutes from "./routes/proposal.routes.js";
import multer from "multer";
import { cleanupUploadedFiles } from "./config/multer.config.js";

const createApp = () => {
    const app = express();

    // Security Middleware
    app.use(helmet());

    app.use(
        cors({
            origin: process.env.FRONTEND_URL || "http://localhost:5173",
            credentials: true
        })
    );

    // Middleware
    app.use(express.json({ limit: "10kb" }));

    // Routes
    app.use("/api/auth", authRoutes);
    app.use("/api/users", userRoutes);
    app.use("/api/notifications", notificationRoutes);
    app.use("/api/device-tokens", deviceTokenRoutes);
    app.use("/api/tasks", taskRoutes);
    app.use("/api/submissions", submissionRoutes);
    app.use("/api/teams", teamRoutes);
    app.use("/api/invitations", invitationRoutes);
    app.use("/api/projects", projectRoutes);
    app.use("/api/projects", proposalRoutes);
    // Health Check
    app.get("/", (req, res) => {
        res.status(200).json({
            success: true,
            message: "GradTrack Backend is running!"
        });
    });

    // Handle Not Found Routes
    app.use((req, res) => {
        res.status(404).json({
            success: false,
            message: `Route not found: ${req.method} ${req.originalUrl}`
        });
    });

    // Global Error Handler
    app.use(async (error, req, res, next) => {
        // If response was already sent
        if (res.headersSent) {
            return next(error);
        }

        let statusCode = 500;
        let message = "Internal Server Error";
        let errors;

        try {
            await cleanupUploadedFiles(req);
        } catch (cleanupError) {
            console.error("Upload cleanup failed:", cleanupError.message);
        }

        if (error instanceof multer.MulterError) {
            statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
            message = error.code === "LIMIT_FILE_SIZE"
                ? "Uploaded file exceeds the 25 MB size limit."
                : error.code === "LIMIT_FILE_COUNT"
                    ? "Only one file may be uploaded."
                    : error.code === "LIMIT_PART_COUNT"
                        ? "Too many multipart form parts."
                        : error.message;
        }

        // 1. MongoDB Duplicate Key Error
        else if (error.code === 11000) {
            statusCode = 409;
            message = "This value already exists.";

            const duplicatedFields = Object.keys(error.keyPattern || {});

            if (duplicatedFields.length > 0) {
                errors = duplicatedFields.map((field) => ({
                    field,
                    message: `${field} already exists.`
                }));
            }
        }

        // 2. Mongoose Validation Error
        else if (error.name === "ValidationError") {
            statusCode = 400;
            message = "Validation failed.";

            errors = Object.values(error.errors || {}).map((item) => ({
                field: item.path,
                message: item.message
            }));
        }

        // 3. Mongoose Cast Error
        else if (error.name === "CastError") {
            statusCode = 400;
            message = "Invalid data format.";
        }

        // 4. Zod Validation Error
        else if (
            error.name === "ZodError" ||
            Array.isArray(error.issues)
        ) {
            statusCode = 400;
            message = "Validation failed.";

            errors = error.issues.map((issue) => ({
                field: issue.path.join("."),
                message: issue.message
            }));
        }

        // 5. Errors with explicit status code
        else if (error.statusCode || error.status) {
            const providedStatus = error.statusCode || error.status;

            if (
                Number.isInteger(providedStatus) &&
                providedStatus >= 400 &&
                providedStatus <= 599
            ) {
                statusCode = providedStatus;

                message = statusCode < 500
                    ? error.message
                    : "Internal Server Error";
            }
        }

        // Log unexpected server errors
        if (statusCode >= 500) {
            console.error("Server Error:", error);
        }

        const response = {
            success: false,
            message
        };

        if (errors && errors.length > 0) {
            response.errors = errors;
        }

        return res.status(statusCode).json(response);
    });

    return app;
};

export default createApp;
