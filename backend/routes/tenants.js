const express = require("express");
const router = express.Router();

const bcrypt = require("bcrypt");

const Tenant = require("../models/Tenant");
const Room = require("../models/Room");
const User = require("../models/User");

const { verifyToken } = require("../middleware/auth");
// GET /api/tenants
router.get("/", verifyToken, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only admins can view tenants",
      });
    }

    const tenants = await Tenant.find({});
    res.json(tenants);
  } catch (error) {
    res.status(500).json({
      message: "Failed to retrieve tenants",
    });
  }
});

// GET /api/tenants/me - Logged-in tenant profile
router.get("/me", verifyToken, async (req, res) => {
  try {
    if (req.user.role !== "tenant") {
      return res.status(403).json({
        message: "Only tenants can access this endpoint",
      });
    }

    const tenant = await Tenant.findById(req.user.tenantId);

    if (!tenant) {
      return res.status(404).json({
        message: "Tenant profile not found",
      });
    }

    res.json(tenant);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to fetch tenant profile",
    });
  }
});
// POST /api/tenants - Create Tenant (Admin only)
router.post("/", verifyToken, async (req, res) => {
  const {
    name,
    phone,
    email,
    emergencyContact,
    roomId,
    joinDate,
    rentPlan,
    rentAmount,
    username,
    password,
  } = req.body;

  if (
    !name ||
    !phone ||
    !email ||
    !emergencyContact ||
    !roomId ||
    !joinDate ||
    !rentPlan ||
    !rentAmount ||
    !username ||
    !password
  ) {
    return res.status(400).json({
      message: "All fields are required",
    });
  }

  try {
    // Only admin can create tenants
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only admins can create tenants",
      });
    }

    // Check if username already exists
    const existingUser = await User.find({
      username: username.toLowerCase(),
    });

    if (existingUser.length > 0) {
      return res.status(400).json({
        message: "Username already exists",
      });
    }

    // Check room
    const room = await Room.findById(roomId);

    if (!room) {
      return res.status(404).json({
        message: "Room not found",
      });
    }

    if (room.currentOccupancy >= room.capacity) {
      return res.status(400).json({
        message: "Room is full",
      });
    }

    // Calculate due date
    const join = new Date(joinDate);
    const due = new Date(joinDate);

    if (rentPlan === "Monthly") {
      due.setDate(join.getDate() + 30);
    } else if (rentPlan === "6-Months") {
      due.setDate(join.getDate() + 180);
    } else if (rentPlan === "Yearly") {
      due.setDate(join.getDate() + 365);
    }

    // Create tenant
    const tenant = await Tenant.create({
      name,
      phone,
      email,
      emergencyContact,
      roomId,
      roomNumber: room.number,
      joinDate,
      rentPlan,
      rentAmount: Number(rentAmount),
      rentStatus: "Unpaid",
      dueDate: due.toISOString().split("T")[0],
      username: username.toLowerCase(),
      status: "Active",
    });

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create login
    await User.create({
      username: username.toLowerCase(),
      password: hashedPassword,
      role: "tenant",
      name,
      tenantId: tenant.id || tenant._id,
    });

    // Increase room occupancy
    await Room.findByIdAndUpdate(roomId, {
      currentOccupancy: room.currentOccupancy + 1,
    });

    res.status(201).json({
      message: "Tenant created successfully",
      tenant,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to create tenant",
    });
  }
});

// POST /api/tenants/:id/reset-password - Reset Tenant Password (Admin only)
router.post("/:id/reset-password", verifyToken, async (req, res) => {
  try {
    // Only admins can reset tenant passwords
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only admins can reset tenant passwords",
      });
    }

    const { newPassword } = req.body;

    if (
      !newPassword ||
      typeof newPassword !== "string" ||
      newPassword.length < 8
    ) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters",
      });
    }

    // Find tenant
    const tenant = await Tenant.findById(req.params.id);

    if (!tenant) {
      return res.status(404).json({
        message: "Tenant not found",
      });
    }

    // Find associated login account
    const users = await User.find({
      tenantId: String(tenant._id),
    });

    const user = users[0];

    if (!user) {
      return res.status(404).json({
        message: "Tenant login account not found",
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update login password
    await User.findByIdAndUpdate(
      user._id || user.id,
      { password: hashedPassword },
      { new: true },
    );

    res.json({
      message: "Tenant password reset successfully",
    });
  } catch (error) {
    console.error("Password reset error:", error);

    res.status(500).json({
      message: "Failed to reset tenant password",
    });
  }
});
// PUT /api/tenants/:id - Update Tenant (Admin only)
// PUT /api/tenants/:id - Update Tenant (Admin only)
router.put("/:id", verifyToken, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only admins can update tenants",
      });
    }

    const tenant = await Tenant.findById(req.params.id);

    if (!tenant) {
      return res.status(404).json({
        message: "Tenant not found",
      });
    }

    const allowedFields = [
      "name",
      "phone",
      "email",
      "emergencyContact",
      "rentStatus",
      "dueDate",
      "rentPlan",
      "rentAmount",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (
      updates.rentStatus &&
      !["Paid", "Unpaid"].includes(updates.rentStatus)
    ) {
      return res.status(400).json({
        message: "Invalid rent status",
      });
    }

    if (
      updates.rentPlan &&
      !["Monthly", "6-Months", "Yearly"].includes(updates.rentPlan)
    ) {
      return res.status(400).json({
        message: "Invalid rent plan",
      });
    }

    if (updates.rentAmount !== undefined) {
      const amount = Number(updates.rentAmount);

      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
          message: "Rent amount must be greater than zero",
        });
      }

      updates.rentAmount = amount;
    }

    const updatedTenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      updates,
      {
        new: true,
        runValidators: true,
      },
    );

    // Synchronize the tenant's name with their login account
    if (updates.name) {
      const users = await User.find({
        tenantId: String(updatedTenant._id),
      });

      if (users.length > 0) {
        await User.findByIdAndUpdate(
          users[0]._id || users[0].id,
          { name: updates.name },
          { new: true },
        );
      }
    }

    res.json({
      message: "Tenant updated successfully",
      tenant: updatedTenant,
    });
  } catch (error) {
    console.error("Tenant update error:", error);

    res.status(500).json({
      message: "Failed to update tenant",
    });
  }
});
// POST /api/tenants/:id/checkout - Checkout Tenant (Admin only)
router.post("/:id/checkout", verifyToken, async (req, res) => {
  try {
    // Only admin can checkout tenants
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only admins can checkout tenants",
      });
    }

    const tenant = await Tenant.findById(req.params.id);

    if (!tenant) {
      return res.status(404).json({
        message: "Tenant not found",
      });
    }

    if (tenant.status === "Inactive") {
      return res.status(400).json({
        message: "Tenant is already checked out",
      });
    }

    // Release room occupancy
    const room = await Room.findById(tenant.roomId);

    if (room && room.currentOccupancy > 0) {
      await Room.findByIdAndUpdate(tenant.roomId, {
        currentOccupancy: Math.max(0, room.currentOccupancy - 1),
      });
    }

    // Update tenant status
    const updatedTenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      {
        status: "Inactive",
        roomId: "checked-out",
        roomNumber: "None",
      },
      { new: true },
    );

    // Delete tenant login account
    const users = await User.find({
      tenantId: req.params.id,
    });

    if (users.length > 0) {
      await User.findByIdAndDelete(users[0].id || users[0]._id);
    }

    res.json({
      message: "Tenant checked out successfully",
      tenant: updatedTenant,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to checkout tenant",
    });
  }
});

// DELETE /api/tenants/:id - Permanently Delete Tenant (Admin only)
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only admins can delete tenants",
      });
    }

    const tenant = await Tenant.findById(req.params.id);

    if (!tenant) {
      return res.status(404).json({
        message: "Tenant not found",
      });
    }

    // Active tenants must be checked out first
    if (tenant.status === "Active") {
      return res.status(400).json({
        message: "Please checkout the tenant before deleting",
      });
    }

    // Delete associated login account, if one exists
    const users = await User.find({
      tenantId: String(tenant._id),
    });

    for (const user of users) {
      await User.findByIdAndDelete(user._id || user.id);
    }

    // Delete tenant record only.
    // Payment and grievance history remains untouched.
    await Tenant.findByIdAndDelete(req.params.id);

    res.json({
      message: "Tenant permanently deleted successfully",
    });
  } catch (error) {
    console.error("Tenant deletion error:", error);

    res.status(500).json({
      message: "Failed to delete tenant",
    });
  }
});

module.exports = router;
