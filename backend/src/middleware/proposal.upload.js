
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { randomUUID } from "node:crypto";
import { fileTypeFromFile } from "file-type";
import { unlink } from "node:fs/promises";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Store uploaded proposals inside backend/uploads/proposals
const uploadDir = path.resolve(__dirname, "../../uploads/proposals");

fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname)
            .replace(/[^a-zA-Z0-9.]/g, "")
            .slice(0, 20);

        const uniqueName = `${Date.now()}-${randomUUID()}${extension}`;

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage,
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const allowed = {
            ".pdf": ["application/pdf"],
            ".doc": ["application/msword"],
            ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]
        };
        if (!allowed[extension]?.includes(file.mimetype)) {
            const error = new Error("Only PDF, DOC, and DOCX proposals are allowed.");
            error.statusCode = 400;
            return callback(error);
        }
        callback(null, true);
    },
    limits: {
        fileSize: 20 * 1024 * 1024,
        files: 1,
        fields: 1,
        parts: 2,
        fieldSize: 2000
    }
});

export const validateProposalFile = async (req, res, next) => {
    if (!req.file) return next();
    try {
        const extension = path.extname(req.file.originalname).toLowerCase();
        const detected = await fileTypeFromFile(req.file.path);
        const valid = extension === ".docx"
            ? detected?.mime === "application/zip"
            : extension === ".doc"
                ? ["application/msword", "application/x-cfb"].includes(detected?.mime)
                : detected?.mime === "application/pdf";
        if (!valid) {
            await unlink(req.file.path);
            return res.status(400).json({ success: false, message: "Proposal content does not match its file extension." });
        }
        next();
    } catch (error) {
        await unlink(req.file.path).catch(() => {});
        next(error);
    }
};

export default upload;
