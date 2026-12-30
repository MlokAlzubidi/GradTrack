import { cleanupUploadedFiles } from "../config/multer.config.js";

export const validate = (schema, { cleanupUploads = false } = {}) => {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);

        if (!result.success) {
            const sendValidationError = () => res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });

            if (!cleanupUploads) return sendValidationError();

            return cleanupUploadedFiles(req)
                .catch((error) => {
                    console.error("Upload cleanup failed:", error.message);
                })
                .then(sendValidationError);
        }

        req.body = result.data;
        next();
    };
};
