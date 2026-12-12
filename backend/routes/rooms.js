const express = require("express");
const router = express.Router();
const Room = require("../models/Room");
const { verifyToken } = require("../middleware/auth");

// GET /api/rooms - Get all rooms
router.get("/", verifyToken, async (req, res) => {
  try {
    const rooms = await Room.find({});
    res.json(rooms);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve rooms" });
  }
});

// POST /api/rooms - Create a new room (Admin only)
router.post("/", verifyToken, async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Only admins can create rooms" });
  }

  const { number, type, rent, capacity } = req.body;

  if (!number || !type || !rent || !capacity) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    // Check if room number already exists
    const existing = await Room.find({ number });
    if (existing.length > 0) {
      return res.status(400).json({ message: "Room number already exists" });
    }

    const room = await Room.create({
      number,
      type,
      rent: Number(rent),
      capacity: Number(capacity),
      currentOccupancy: 0,
    });

    res.status(201).json(room);
  } catch (error) {
    res.status(500).json({ message: "Failed to create room" });
  }
});

// PUT /api/rooms/:id - Update room details (Admin only)
router.put("/:id", verifyToken, async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Only admins can update rooms" });
  }

  const { number, type, rent, capacity } = req.body;

  try {
    const existingRoom = await Room.findById(req.params.id);
    if (!existingRoom) {
      return res.status(404).json({ message: "Room not found" });
    }

    const updates = {};
    if (number !== undefined && String(number).trim()) {
      updates.number = String(number).trim();
    }
    if (type !== undefined && String(type).trim()) {
      updates.type = String(type).trim();
    }
    if (rent !== undefined) {
      const parsedRent = Number(rent);
      if (!Number.isFinite(parsedRent) || parsedRent <= 0) {
        return res.status(400).json({ message: "Rent must be greater than zero" });
      }
      updates.rent = parsedRent;
    }
    if (capacity !== undefined) {
      const parsedCap = Number(capacity);
      if (!Number.isInteger(parsedCap) || parsedCap < existingRoom.currentOccupancy || parsedCap <= 0) {
        return res.status(400).json({
          message: `Capacity must be at least current occupancy (${existingRoom.currentOccupancy})`,
        });
      }
      updates.capacity = parsedCap;
    }

    const updated = await Room.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: "Failed to update room" });
  }
});

// DELETE /api/rooms/:id - Delete room (Admin only)
router.delete("/:id", verifyToken, async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Only admins can delete rooms" });
  }

  try {
    const room = await Room.findById(req.params.id);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    if (room.currentOccupancy > 0) {
      return res.status(400).json({ message: "Cannot delete an occupied room" });
    }

    await Room.findByIdAndDelete(req.params.id);
    res.json({ message: "Room deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete room" });
  }
});

module.exports = router;
