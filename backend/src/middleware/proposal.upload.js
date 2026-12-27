
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { randomUUID } from "node:crypto";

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
    limits: {
        fileSize: 20 * 1024 * 1024,
        files: 1
    }
});

export default upload;
