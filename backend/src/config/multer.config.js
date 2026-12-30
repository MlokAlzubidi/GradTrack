
import multer from "multer";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { fileTypeFromFile } from "file-type";

const uploadDirectory = "uploads/submissions";

// Create upload directory if it does not exist
mkdirSync(uploadDirectory, { recursive: true });

// Allowed extensions and MIME types
const allowedTypes = {
    ".pdf": ["application/pdf"],

    ".doc": ["application/msword"],
    ".docx": [
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ],

    ".ppt": ["application/vnd.ms-powerpoint"],
    ".pptx": [
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    ],

    ".xls": ["application/vnd.ms-excel"],
    ".xlsx": [
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ],

    ".jpg": ["image/jpeg"],
    ".jpeg": ["image/jpeg"],
    ".png": ["image/png"],
    ".gif": ["image/gif"],
    ".webp": ["image/webp"],

    ".mp3": ["audio/mpeg"],
    ".wav": ["audio/wav", "audio/x-wav"],
    ".mp4": ["video/mp4"],
    ".webm": ["video/webm"],

    ".zip": ["application/zip"],
    ".rar": ["application/vnd.rar"],
    ".7z": ["application/x-7z-compressed"]
};

// File storage configuration
const storage = multer.diskStorage({
    destination: (req, file, callback) => {
        callback(null, uploadDirectory);
    },

    filename: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const uniqueName = `${randomUUID()}${extension}`;

        callback(null, uniqueName);
    }
});

// Check file extension and declared MIME type
const fileFilter = (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedMimeTypes = allowedTypes[extension];

    if (!allowedMimeTypes || !allowedMimeTypes.includes(file.mimetype)) {
        const error = new Error("File type is not allowed");
        error.statusCode = 400;
        return callback(error);
    }

    callback(null, true);
};

// Multer configuration
const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 25 * 1024 * 1024,
        files: 1,
        fields: 1,
        parts: 2,
        fieldSize: 1024
    }
});

// Verify actual file content after upload
export const validateUploadedFile = async (req, res, next) => {
    if (!req.file) {
        return next();
    }

    try {
        const extension = path.extname(req.file.originalname).toLowerCase();

        const detectedType = await fileTypeFromFile(req.file.path);

        const isOfficeOpenXml = [
            ".docx",
            ".pptx",
            ".xlsx"
        ].includes(extension);

        const validOfficeArchive =
            isOfficeOpenXml &&
            detectedType?.mime === "application/zip";

        const validFile =
            detectedType &&
            (
                detectedType.mime === allowedTypes[extension]?.[0] ||
                (
                    allowedTypes[extension]?.includes(detectedType.mime)
                ) ||
                validOfficeArchive
            );

        if (!validFile) {
            await unlink(req.file.path);

            return res.status(400).json({
                success: false,
                message: "File content does not match its extension"
            });
        }

        next();

    } catch (error) {
        try {
            await unlink(req.file.path);
        } catch (cleanupError) {
            if (cleanupError.code !== "ENOENT") {
                error.cleanupError = cleanupError;
            }
        }

        next(error);
    }
};

export const cleanupUploadedFiles = async (req) => {
    const files = [];
    if (req.file?.path) files.push(req.file.path);
    if (Array.isArray(req.files)) files.push(...req.files.map((file) => file.path));
    if (req.files && !Array.isArray(req.files)) {
        Object.values(req.files).flat().forEach((file) => {
            if (file?.path) files.push(file.path);
        });
    }

    await Promise.all(files.filter(Boolean).map(async (filePath) => {
        try {
            await unlink(filePath);
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
        }
    }));
};

export default upload;
