import multer from "multer";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Allowed file types
const allowedMimeTypes = [
    "application/pdf",

    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
];

// File storage configuration
const storage = multer.diskStorage({

    destination: "uploads/submissions",

    filename: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();

        const uniqueName = `${randomUUID()}${extension}`;

        callback(null, uniqueName);
    }
});

// File type validation
const fileFilter = (req, file, callback) => {

    if (allowedMimeTypes.includes(file.mimetype)) {
        return callback(null, true);
    }

    callback(
        new Error("Only PDF, Word, and PowerPoint files are allowed")
    );
};

// Multer configuration
const upload = multer({
    storage,
    fileFilter
});

export default upload;