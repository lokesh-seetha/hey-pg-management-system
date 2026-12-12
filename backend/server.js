require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { connectDB } = require("./config/db");

const { verifyToken } = require("./middleware/auth");

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

async function startServer() {
  const isMongoConnected = await connectDB();

  if (!isMongoConnected) {
    console.error("MongoDB connection failed. Server startup aborted.");
    process.exit(1);
  }
  // Load MCP server only after MongoDB connection
  const { handleMcpRequest } = require("./mcp/server");

  // Import routes only after database connection
  const authRoutes = require("./routes/auth");
  const roomRoutes = require("./routes/rooms");
  const tenantRoutes = require("./routes/tenants");
  const paymentRoutes = require("./routes/payments");
  const grievanceRoutes = require("./routes/grievances");
  const emergencyRoutes = require("./routes/emergencies");
  const menuRoutes = require("./routes/menus");
  const attendanceRoutes = require("./routes/attendance");
  const feedbackRoutes = require("./routes/feedback");

  app.use("/api/auth", authRoutes);
  app.use("/api/rooms", roomRoutes);
  app.use("/api/tenants", tenantRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/grievances", grievanceRoutes);
  app.use("/api/emergencies", emergencyRoutes);
  app.use("/api/menu", menuRoutes);
  app.use("/api/attendance", attendanceRoutes);
  app.use("/api/feedback", feedbackRoutes);
  // MCP endpoint - protected by JWT authentication (Bearer header, ?token= query, or x-api-key)
  app.all("/mcp", verifyToken, handleMcpRequest);

  app.get("/api/health", (req, res) => {
    res.json({
      status: "healthy",
      database: "mongodb",
      timestamp: new Date(),
      environment: process.env.NODE_ENV || "development",
    });
  });

  app.listen(PORT, () => {
    console.log(`HEY-PG Backend Running on Port ${PORT}`);
    console.log(`http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
