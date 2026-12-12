const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const bcrypt = require("bcrypt");
const { verifyToken } = require("../middleware/auth");

// POST /api/auth/login
// Authenticates both admin and tenants.
router.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res
      .status(400)
      .json({ message: "Username and password are required" });
  }

  try {
    // Look up user in the database
    const users = await User.find({ username: username.toLowerCase() });
    const user = users[0];

    if (!user) {
      return res.status(401).json({ message: "Invalid username or password" });
    }

    const isPlainTextMatch = user.password === password;
    const isHashedMatch = user.password
      ? await bcrypt.compare(password, user.password).catch(() => false)
      : false;

    if (!isPlainTextMatch && !isHashedMatch) {
      return res.status(401).json({ message: "Invalid username or password" });
    }
    // Generate JWT token
    const token = jwt.sign(
      {
        id: user.id || user._id,
        username: user.username,
        role: user.role,
        tenantId: user.tenantId,
      },
      process.env.JWT_SECRET,
      { expiresIn: "24h" },
    );

    // Success response with user details and token
    return res.json({
      message: "Login successful",
      token: token,
      user: {
        id: user.id || user._id,
        username: user.username,
        role: user.role, // 'admin' or 'tenant'
        name: user.name,
        tenantId: user.tenantId,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Server error during login" });
  }
});

// GET /api/auth/mcp-token
// Issues a 30-day MCP connection token for the logged-in admin to connect Claude.
router.get("/mcp-token", verifyToken, (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Only admins can generate MCP tokens" });
  }

  const mcpToken = jwt.sign(
    {
      id: req.user.id,
      username: req.user.username,
      role: req.user.role,
      tenantId: req.user.tenantId,
      purpose: "mcp",
    },
    process.env.JWT_SECRET,
    { expiresIn: "30d" },
  );

  const protocol = req.headers["x-forwarded-proto"] || req.protocol;
  const host = req.get("host");
  const baseUrl = `${protocol}://${host}`;

  return res.json({
    token: mcpToken,
    mcpUrl: `${baseUrl}/mcp?token=${mcpToken}`,
    endpoint: `${baseUrl}/mcp`,
    expiresIn: "30d",
  });
});

module.exports = router;
