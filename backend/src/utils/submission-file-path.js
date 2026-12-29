import path from "node:path";

export const submissionUploadDirectory = path.resolve("uploads", "submissions");

export const resolveSubmissionFilePath = (file) => {
    const storedName = file?.storedName;

    // Both "/" and "\" are rejected so the check works the same on Windows, macOS, and Linux
    if (
        !storedName ||
        /[\\/]/.test(storedName) ||
        storedName === "." ||
        storedName === ".." ||
        path.basename(storedName) !== storedName
    ) {
        const error = new Error("Invalid submission file path");
        error.statusCode = 400;
        throw error;
    }

    const resolvedPath = path.resolve(submissionUploadDirectory, storedName);
    const rootWithSeparator = `${submissionUploadDirectory}${path.sep}`;

    if (!resolvedPath.startsWith(rootWithSeparator)) {
        const error = new Error("Invalid submission file path");
        error.statusCode = 400;
        throw error;
    }

    return resolvedPath;
};
