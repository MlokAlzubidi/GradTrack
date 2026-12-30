import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

import {
    submissionUploadDirectory,
    resolveSubmissionFilePath
} from "../utils/submission-file-path.js";

test("resolves stored submission names inside the absolute upload directory", () => {
    const resolved = resolveSubmissionFilePath({ storedName: "submission.pdf" });
    assert.equal(resolved, path.join(submissionUploadDirectory, "submission.pdf"));
    assert.equal(resolved.startsWith(`${submissionUploadDirectory}${path.sep}`), true);
});

test("rejects missing, nested, and traversal submission filenames", () => {
    for (const storedName of [undefined, "", "../outside.pdf", "nested/file.pdf", "nested\\file.pdf", "..", "."]) {
        assert.throws(
            () => resolveSubmissionFilePath({ storedName }),
            { message: "Invalid submission file path", statusCode: 400 }
        );
    }
});
