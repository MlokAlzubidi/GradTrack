
import User from "../models/user.model.js";
import generateToken from "../utils/generateToken.js";

// Prepare safe user response
const createUserResponse = (user) => {
    const userResponse = user.toObject();

    delete userResponse.password;
    delete userResponse.tokenVersion;
    delete userResponse.isActive;
    delete userResponse.__v;

    return userResponse;
};

// Get the currently authenticated user's profile
export const getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user.userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Profile retrieved successfully.",
            user: createUserResponse(user)
        });

    } catch (error) {
        console.error("Get profile error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve user profile."
        });
    }
};

export const listSupervisors = async (req, res) => {
    try {
        const supervisors = await User.find({ role: "supervisor", isActive: true })
            .select("_id fullName email staffId acceptingSupervision")
            .sort({ fullName: 1 });

        return res.status(200).json({
            success: true,
            message: "Supervisors retrieved successfully.",
            supervisors: supervisors.map((supervisor) => {
                const id = supervisor._id.toString();

                return {
                    _id: id,
                    id,
                    fullName: supervisor.fullName,
                    name: supervisor.fullName,
                    email: supervisor.email,
                    staffId: supervisor.staffId,
                    acceptingSupervision: supervisor.acceptingSupervision === true
                };
            })
        });
    } catch (error) {
        console.error("List supervisors error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve supervisors."
        });
    }
};

// Update the currently authenticated user's profile
export const updateMe = async (req, res) => {
    try {
        const { fullName, email, acceptingSupervision } = req.body;

        if (acceptingSupervision !== undefined && req.user.role !== "supervisor") {
            return res.status(403).json({
                success: false,
                message: "Only supervisors can update supervision availability."
            });
        }

        const user = await User.findById(req.user.userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        // Update allowed fields only
        if (fullName !== undefined) {
            user.fullName = fullName;
        }

        if (email !== undefined) {
            if (email.trim() === "") {
                user.email = undefined;
            } else {
                user.email = email.trim().toLowerCase();
            }
        }

        if (acceptingSupervision !== undefined) {
            user.acceptingSupervision = acceptingSupervision;
        }

        // Save changes with Mongoose validation
        await user.save();

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            user: createUserResponse(user)
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This email is already registered."
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: "Invalid profile data.",
                errors: Object.values(error.errors).map((item) => ({
                    field: item.path,
                    message: item.message
                }))
            });
        }

        console.error("Update profile error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to update user profile."
        });
    }
};


// Change the currently authenticated user's password
export const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        const user = await User.findById(req.user.userId).select("+password");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        // Verify current password
        const isMatch = await user.comparePassword(currentPassword);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Current password is incorrect."
            });
        }

        // Prevent using the same password
        if (currentPassword === newPassword) {
            return res.status(400).json({
                success: false,
                message: "New password must be different from current password."
            });
        }

        // Update password and invalidate old tokens
        user.password = newPassword;
        user.tokenVersion = (user.tokenVersion ?? 0) + 1;

        await user.save();

        // Generate a new token for the current session
        const token = generateToken(user);

        return res.status(200).json({
            success: true,
            message: "Password changed successfully.",
            token
        });

    } catch (error) {
        console.error("Change password error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to change user password."
        });
    }
};
