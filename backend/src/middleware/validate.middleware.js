import { cleanupUploadedFiles } from "../config/multer.config.js";

export const validate = (schema, { cleanupUploads = false } = {}) => {
    return async (req, res, next) => {
        const result = schema.safeParse(req.body);

        if (!result.success) {
            if (cleanupUploads) await cleanupUploadedFiles(req);
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });
        }

        req.body = result.data;
        next();
    };
};
