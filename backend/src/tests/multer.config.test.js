
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { unlink } from "node:fs/promises";

import upload, {
    validateUploadedFile
} from "../config/multer.config.js";

const app = express();

const uploadedFiles = [];

app.post(
    "/upload",
    upload.single("file"),
    validateUploadedFile,
    (req, res) => {
        if (req.file?.path) {
            uploadedFiles.push(req.file.path);
        }

        res.status(200).json({
            success: true,
            message: "File uploaded successfully",
            file: {
                originalName: req.file.originalname,
                storedName: req.file.filename,
                mimeType: req.file.mimetype,
                size: req.file.size
            }
        });
    }
);

app.use((error, req, res, next) => {
    res.status(400).json({
        success: false,
        message: error.message
    });
});

afterEach(async () => {
    await Promise.all(
        uploadedFiles.map(async (filePath) => {
            try {
                await unlink(filePath);
            } catch (error) {
                if (error.code !== "ENOENT") {
                    throw error;
                }
            }
        })
    );

    uploadedFiles.length = 0;
});

// Test 1: Accept a valid PDF file
test("should accept a valid PDF file", async () => {
    const pdfBuffer = Buffer.from(
        "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
    );

    const response = await request(app)
        .post("/upload")
        .attach("file", pdfBuffer, {
            filename: "homework.pdf",
            contentType: "application/pdf"
        });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.file.originalName, "homework.pdf");
    assert.equal(response.body.file.mimeType, "application/pdf");

    assert.ok(response.body.file.storedName);
    assert.notEqual(response.body.file.storedName, "homework.pdf");
});

// Test 2: Reject a fake PDF file
test("should reject a file with fake PDF extension", async () => {
    const fakePdfBuffer = Buffer.from(
        "This is a text file, not a real PDF"
    );

    const response = await request(app)
        .post("/upload")
        .attach("file", fakePdfBuffer, {
            filename: "fake.pdf",
            contentType: "application/pdf"
        });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);

    assert.equal(
        response.body.message,
        "File content does not match its extension"
    );
});
