const { z } = require("zod");
const bcrypt = require("bcrypt");
const Room = require("../models/Room");
const Tenant = require("../models/Tenant");
const User = require("../models/User");
const Grievance = require("../models/Grievance");
const Payment = require("../models/Payment");
const Menu = require("../models/Menu");
const EmergencyAlert = require("../models/EmergencyAlert");

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function jsonResult(data, prefix) {
  const body = JSON.stringify(data, null, 2);
  return {
    content: [{ type: "text", text: prefix ? `${prefix}\n${body}` : body }],
  };
}

function errorResult(message) {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

function requireAdmin(user, actionDescription) {
  if (!user || user.role !== "admin") {
    return errorResult(`Access denied. Only administrators can ${actionDescription}.`);
  }
  return null;
}

function calculateNextDueDate(baseDateStr, rentPlan) {
  const base = new Date(baseDateStr);
  const next = Number.isNaN(base.getTime()) ? new Date() : new Date(base);

  if (rentPlan === "Monthly") {
    next.setDate(next.getDate() + 30);
  } else if (rentPlan === "6-Months") {
    next.setDate(next.getDate() + 180);
  } else if (rentPlan === "Yearly") {
    next.setDate(next.getDate() + 365);
  }

  return next.toISOString().split("T")[0];
}

function sanitizeTenant(tenant) {
  return {
    _id: tenant._id,
    name: tenant.name,
    phone: tenant.phone,
    email: tenant.email,
    emergencyContact: tenant.emergencyContact,
    roomId: tenant.roomId,
    roomNumber: tenant.roomNumber,
    rentAmount: tenant.rentAmount,
    rentStatus: tenant.rentStatus,
    dueDate: tenant.dueDate,
    status: tenant.status,
    joinDate: tenant.joinDate,
    rentPlan: tenant.rentPlan,
    username: tenant.username,
  };
}

async function resolveRoom({ roomId, roomNumber }) {
  if (roomId) {
    return await Room.findById(roomId);
  }
  if (roomNumber) {
    const matches = await Room.find({ number: String(roomNumber).trim() });
    return matches[0] || null;
  }
  return null;
}

async function resolveTenant({ tenantId, username, name }) {
  if (tenantId) {
    return await Tenant.findById(tenantId);
  }
  if (username) {
    const matches = await Tenant.find({ username: username.toLowerCase().trim() });
    return matches[0] || null;
  }
  if (name) {
    const all = await Tenant.find({ status: "Active" });
    const needle = name.toLowerCase().trim();
    return all.find((t) => t.name.toLowerCase() === needle) || null;
  }
  return null;
}

function registerTools(server, user) {
  server.tool(
    "get_rooms",
    "Retrieve all room details from the HEY-PG hostel management system.",
    {},
    async () => {
      const denied = requireAdmin(user, "retrieve all room details");
      if (denied) return denied;
      try {
        const rooms = await Room.find({});
        return jsonResult(rooms);
      } catch (error) {
        return errorResult(`Failed to retrieve rooms: ${error.message}`);
      }
    },
  );

  server.tool(
    "add_room",
    "Create a new room in the HEY-PG hostel management system. Only administrators can use this tool.",
    {
      number: z.string().min(1).describe("Room number, for example 105"),
      type: z.string().min(1).describe("Room type, e.g. Single Sharing, Double Sharing, Triple Sharing, Four Sharing"),
      rent: z.number().positive().describe("Monthly rent amount"),
      capacity: z.number().int().positive().describe("Total number of beds"),
    },
    async ({ number, type, rent, capacity }) => {
      const denied = requireAdmin(user, "create rooms");
      if (denied) return denied;
      try {
        const existing = await Room.find({ number: String(number).trim() });
        if (existing.length > 0) {
          return errorResult(`Room ${number} already exists.`);
        }

        const room = await Room.create({
          number: String(number).trim(),
          type: type.trim(),
          rent,
          capacity,
          currentOccupancy: 0,
        });

        return jsonResult(room, "Room created successfully:");
      } catch (error) {
        return errorResult(`Failed to create room: ${error.message}`);
      }
    },
  );

  server.tool(
    "update_room",
    "Update an existing room's type, monthly rent, or capacity by roomId or roomNumber.",
    {
      roomId: z.string().optional().describe("MongoDB ID of the room"),
      roomNumber: z.string().optional().describe("Room number, e.g. 101"),
      type: z.string().min(1).optional().describe("Updated room type"),
      rent: z.number().positive().optional().describe("Updated monthly rent amount"),
      capacity: z.number().int().positive().optional().describe("Updated total number of beds"),
    },
    async ({ roomId, roomNumber, type, rent, capacity }) => {
      const denied = requireAdmin(user, "update rooms");
      if (denied) return denied;
      try {
        const room = await resolveRoom({ roomId, roomNumber });
        if (!room) {
          return errorResult("Room not found. Provide a valid roomId or roomNumber.");
        }

        const updates = {};
        if (type !== undefined) updates.type = type.trim();
        if (rent !== undefined) updates.rent = rent;
        if (capacity !== undefined) {
          if (capacity < room.currentOccupancy) {
            return errorResult(
              `Capacity (${capacity}) cannot be less than current occupancy (${room.currentOccupancy}).`,
            );
          }
          updates.capacity = capacity;
        }

        if (Object.keys(updates).length === 0) {
          return errorResult("Provide at least one field to update (type, rent, or capacity).");
        }

        const updated = await Room.findByIdAndUpdate(room._id, updates, {
          new: true,
          runValidators: true,
        });

        return jsonResult(updated, "Room updated successfully:");
      } catch (error) {
        return errorResult(`Failed to update room: ${error.message}`);
      }
    },
  );

  server.tool(
    "get_tenants",
    "Retrieve all tenant records from the HEY-PG hostel management system.",
    {},
    async () => {
      const denied = requireAdmin(user, "retrieve tenant records");
      if (denied) return denied;
      try {
        const tenants = await Tenant.find({});
        return jsonResult(tenants.map(sanitizeTenant));
      } catch (error) {
        return errorResult(`Failed to retrieve tenants: ${error.message}`);
      }
    },
  );

  server.tool(
    "add_tenant",
    "Admit a new tenant into an available room, create their portal login account, and increment room occupancy.",
    {
      name: z.string().min(1).describe("Tenant full name"),
      phone: z.string().min(5).describe("Tenant phone number"),
      email: z.string().email().describe("Tenant email address"),
      emergencyContact: z.string().min(5).describe("Emergency contact name and/or phone"),
      roomNumber: z.string().optional().describe("Room number to assign, e.g. 101"),
      roomId: z.string().optional().describe("MongoDB ID of the room to assign"),
      joinDate: z.string().optional().describe("Join date in YYYY-MM-DD format (defaults to today)"),
      rentPlan: z.enum(["Monthly", "6-Months", "Yearly"]).default("Monthly").describe("Billing plan"),
      rentAmount: z.number().positive().optional().describe("Rent amount (defaults to the room's rent)"),
      username: z.string().optional().describe("Portal login username (auto-generated if omitted)"),
      password: z.string().min(6).optional().describe("Portal login password (defaults to Tenant@123 if omitted)"),
    },
    async ({
      name,
      phone,
      email,
      emergencyContact,
      roomNumber,
      roomId,
      joinDate,
      rentPlan,
      rentAmount,
      username,
      password,
    }) => {
      const denied = requireAdmin(user, "admit tenants");
      if (denied) return denied;
      try {
        const room = await resolveRoom({ roomId, roomNumber });
        if (!room) {
          return errorResult("Room not found. Provide a valid roomNumber or roomId.");
        }
        if (room.currentOccupancy >= room.capacity) {
          return errorResult(`Room ${room.number} is already full (${room.currentOccupancy}/${room.capacity}).`);
        }

        const normalizedUsername = (
          username || `${name.toLowerCase().replace(/[^a-z0-9]/g, "")}${room.number}`
        ).toLowerCase();

        const existingUsers = await User.find({ username: normalizedUsername });
        if (existingUsers.length > 0) {
          return errorResult(`Username '${normalizedUsername}' already exists. Please specify a different username.`);
        }

        const effectiveJoinDate = joinDate || new Date().toISOString().split("T")[0];
        const dueDate = calculateNextDueDate(effectiveJoinDate, rentPlan);
        const rawPassword = password || "Tenant@123";

        const tenant = await Tenant.create({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          emergencyContact: emergencyContact.trim(),
          roomId: String(room._id),
          roomNumber: room.number,
          joinDate: effectiveJoinDate,
          rentPlan,
          rentAmount: Number(rentAmount || room.rent),
          rentStatus: "Unpaid",
          dueDate,
          username: normalizedUsername,
          status: "Active",
        });

        const hashedPassword = await bcrypt.hash(rawPassword, 10);
        await User.create({
          username: normalizedUsername,
          password: hashedPassword,
          role: "tenant",
          name: tenant.name,
          tenantId: String(tenant._id),
        });

        await Room.findByIdAndUpdate(room._id, {
          currentOccupancy: room.currentOccupancy + 1,
        });

        return jsonResult(
          {
            tenant: sanitizeTenant(tenant),
            portalCredentials: {
              username: normalizedUsername,
              password: rawPassword,
            },
          },
          "Tenant admitted successfully:",
        );
      } catch (error) {
        return errorResult(`Failed to admit tenant: ${error.message}`);
      }
    },
  );

  server.tool(
    "update_tenant",
    "Update an existing tenant's contact or billing details by tenantId, username, or name.",
    {
      tenantId: z.string().optional().describe("MongoDB ID of the tenant"),
      username: z.string().optional().describe("Tenant username"),
      name: z.string().optional().describe("Current tenant name (used for lookup if tenantId/username omitted)"),
      newName: z.string().min(1).optional().describe("Updated full name"),
      phone: z.string().min(5).optional().describe("Updated phone number"),
      email: z.string().email().optional().describe("Updated email"),
      emergencyContact: z.string().min(5).optional().describe("Updated emergency contact"),
      rentPlan: z.enum(["Monthly", "6-Months", "Yearly"]).optional().describe("Updated billing plan"),
      rentAmount: z.number().positive().optional().describe("Updated rent amount"),
      rentStatus: z.enum(["Paid", "Unpaid"]).optional().describe("Updated rent status"),
      dueDate: z.string().optional().describe("Updated due date (YYYY-MM-DD)"),
    },
    async ({
      tenantId,
      username,
      name,
      newName,
      phone,
      email,
      emergencyContact,
      rentPlan,
      rentAmount,
      rentStatus,
      dueDate,
    }) => {
      const denied = requireAdmin(user, "update tenants");
      if (denied) return denied;
      try {
        const tenant = await resolveTenant({ tenantId, username, name });
        if (!tenant) {
          return errorResult("Tenant not found. Provide a valid tenantId, username, or active tenant name.");
        }

        const updates = {};
        if (newName !== undefined) updates.name = newName.trim();
        if (phone !== undefined) updates.phone = phone.trim();
        if (email !== undefined) updates.email = email.trim();
        if (emergencyContact !== undefined) updates.emergencyContact = emergencyContact.trim();
        if (rentPlan !== undefined) updates.rentPlan = rentPlan;
        if (rentAmount !== undefined) updates.rentAmount = rentAmount;
        if (rentStatus !== undefined) updates.rentStatus = rentStatus;
        if (dueDate !== undefined) updates.dueDate = dueDate;

        if (Object.keys(updates).length === 0) {
          return errorResult("Provide at least one field to update.");
        }

        const updated = await Tenant.findByIdAndUpdate(tenant._id, updates, {
          new: true,
          runValidators: true,
        });

        if (updates.name) {
          const linkedUsers = await User.find({ tenantId: String(updated._id) });
          if (linkedUsers.length > 0) {
            await User.findByIdAndUpdate(linkedUsers[0]._id, { name: updates.name });
          }
        }

        return jsonResult(sanitizeTenant(updated), "Tenant updated successfully:");
      } catch (error) {
        return errorResult(`Failed to update tenant: ${error.message}`);
      }
    },
  );

  server.tool(
    "get_grievances",
    "Retrieve all tenant grievances and their current status. Only administrators can use this tool.",
    {},
    async () => {
      const denied = requireAdmin(user, "retrieve all grievances");
      if (denied) return denied;
      try {
        const grievances = await Grievance.find({});
        return jsonResult(grievances);
      } catch (error) {
        return errorResult(`Failed to retrieve grievances: ${error.message}`);
      }
    },
  );

  server.tool(
    "update_grievance_status",
    "Update the status of a tenant grievance. Allowed statuses: Pending, In Progress, Resolved. Only administrators can use this tool.",
    {
      grievanceId: z.string().describe("MongoDB ID of the grievance"),
      status: z.enum(["Pending", "In Progress", "Resolved"]).describe("New grievance status"),
    },
    async ({ grievanceId, status }) => {
      const denied = requireAdmin(user, "update grievances");
      if (denied) return denied;
      try {
        const updated = await Grievance.findByIdAndUpdate(
          grievanceId,
          { status },
          { new: true, runValidators: true },
        );
        if (!updated) {
          return errorResult("Grievance not found.");
        }
        return jsonResult(updated, "Grievance updated:");
      } catch (error) {
        return errorResult(`Failed to update grievance: ${error.message}`);
      }
    },
  );

  server.tool(
    "get_payments",
    "Retrieve payment history from the HEY-PG hostel management system. Only administrators can use this tool.",
    {},
    async () => {
      const denied = requireAdmin(user, "retrieve payment records");
      if (denied) return denied;
      try {
        const payments = await Payment.find({});
        return jsonResult(payments);
      } catch (error) {
        return errorResult(`Failed to retrieve payments: ${error.message}`);
      }
    },
  );

  server.tool(
    "record_payment",
    "Record a rent payment for a tenant, mark their rentStatus as Paid, and advance their next dueDate.",
    {
      tenantId: z.string().optional().describe("MongoDB ID of the tenant"),
      tenantName: z.string().optional().describe("Active tenant name if tenantId is unknown"),
      amount: z.number().positive().optional().describe("Amount paid (defaults to tenant's rentAmount)"),
      date: z.string().optional().describe("Payment date in YYYY-MM-DD (defaults to today)"),
      mode: z.enum(["UPI", "Cash", "NetBanking", "Card"]).default("UPI").describe("Payment mode"),
      plan: z.enum(["Monthly", "6-Months", "Yearly"]).optional().describe("Billing plan (defaults to tenant's plan)"),
      monthYear: z.string().optional().describe("Billing cycle label, e.g. December 2026"),
      transactionId: z.string().optional().describe("Optional transaction reference"),
    },
    async ({ tenantId, tenantName, amount, date, mode, plan, monthYear, transactionId }) => {
      const denied = requireAdmin(user, "record payments");
      if (denied) return denied;
      try {
        const tenant = await resolveTenant({ tenantId, name: tenantName });
        if (!tenant) {
          return errorResult("Tenant not found. Provide a valid tenantId or active tenantName.");
        }

        const effectiveDate = date || new Date().toISOString().split("T")[0];
        const effectivePlan = plan || tenant.rentPlan || "Monthly";
        const effectiveMonthYear =
          monthYear ||
          new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });

        const payment = await Payment.create({
          tenantId: String(tenant._id),
          tenantName: tenant.name,
          amount: Number(amount || tenant.rentAmount),
          date: effectiveDate,
          mode,
          plan: effectivePlan,
          transactionId: transactionId || "N/A",
          monthYear: effectiveMonthYear,
        });

        const nextDueStr = calculateNextDueDate(tenant.dueDate, effectivePlan);
        await Tenant.findByIdAndUpdate(tenant._id, {
          rentStatus: "Paid",
          dueDate: nextDueStr,
        });

        return jsonResult({ payment, nextDueDate: nextDueStr }, "Payment recorded successfully:");
      } catch (error) {
        return errorResult(`Failed to record payment: ${error.message}`);
      }
    },
  );

  server.tool(
    "get_pending_payments",
    "Retrieve all tenants whose rent status is Unpaid, including their names, room numbers, rent amounts, and due dates. Only administrators can use this tool.",
    {},
    async () => {
      const denied = requireAdmin(user, "view pending payments");
      if (denied) return denied;
      try {
        const pendingTenants = await Tenant.find({
          rentStatus: "Unpaid",
          status: "Active",
        });

        const pendingPayments = pendingTenants.map((tenant) => ({
          tenantId: tenant._id,
          tenantName: tenant.name,
          roomNumber: tenant.roomNumber,
          rentAmount: tenant.rentAmount,
          dueDate: tenant.dueDate,
          rentStatus: tenant.rentStatus,
        }));

        return jsonResult(pendingPayments);
      } catch (error) {
        return errorResult(`Failed to retrieve pending payments: ${error.message}`);
      }
    },
  );

  server.tool(
    "get_dashboard_summary",
    "Retrieve overall hostel statistics, including total rooms, occupied beds, available beds, active tenants, and occupancy percentage. Only administrators can use this tool.",
    {},
    async () => {
      const denied = requireAdmin(user, "view dashboard statistics");
      if (denied) return denied;
      try {
        const rooms = await Room.find({});
        const tenants = await Tenant.find({});

        const totalRooms = rooms.length;
        const totalBeds = rooms.reduce((sum, room) => sum + Number(room.capacity || 0), 0);
        const occupiedBeds = rooms.reduce(
          (sum, room) => sum + Number(room.currentOccupancy || 0),
          0,
        );
        const availableBeds = totalBeds - occupiedBeds;
        const activeTenants = tenants.filter((tenant) => tenant.status === "Active").length;
        const occupancyPercentage =
          totalBeds > 0 ? Number(((occupiedBeds / totalBeds) * 100).toFixed(2)) : 0;

        return jsonResult({
          totalRooms,
          totalBeds,
          occupiedBeds,
          availableBeds,
          activeTenants,
          occupancyPercentage: `${occupancyPercentage}%`,
        });
      } catch (error) {
        return errorResult(`Failed to retrieve dashboard summary: ${error.message}`);
      }
    },
  );

  server.tool(
    "get_menu",
    "Retrieve the current weekly hostel mess menu (Monday through Sunday).",
    {},
    async () => {
      const denied = requireAdmin(user, "view the mess menu");
      if (denied) return denied;
      try {
        const menu = await Menu.findOne({});
        return jsonResult(menu || {});
      } catch (error) {
        return errorResult(`Failed to retrieve mess menu: ${error.message}`);
      }
    },
  );

  server.tool(
    "update_menu",
    "Update one or more days of the weekly hostel mess menu (breakfast, lunch, dinner). Changes immediately appear in the Mess Schedule page.",
    {
      days: z
        .object({
          Monday: z.object({ breakfast: z.string(), lunch: z.string(), dinner: z.string() }).optional(),
          Tuesday: z.object({ breakfast: z.string(), lunch: z.string(), dinner: z.string() }).optional(),
          Wednesday: z.object({ breakfast: z.string(), lunch: z.string(), dinner: z.string() }).optional(),
          Thursday: z.object({ breakfast: z.string(), lunch: z.string(), dinner: z.string() }).optional(),
          Friday: z.object({ breakfast: z.string(), lunch: z.string(), dinner: z.string() }).optional(),
          Saturday: z.object({ breakfast: z.string(), lunch: z.string(), dinner: z.string() }).optional(),
          Sunday: z.object({ breakfast: z.string(), lunch: z.string(), dinner: z.string() }).optional(),
        })
        .describe("Object mapping weekday names to breakfast, lunch, and dinner strings"),
    },
    async ({ days }) => {
      const denied = requireAdmin(user, "update the mess menu");
      if (denied) return denied;
      try {
        const updates = {};
        for (const day of DAYS_OF_WEEK) {
          if (days[day]) {
            updates[day] = days[day];
          }
        }
        if (Object.keys(updates).length === 0) {
          return errorResult("Provide at least one weekday menu to update.");
        }

        const updated = await Menu.findOneAndUpdate({}, updates, {
          new: true,
          upsert: true,
        });
        return jsonResult(updated, "Weekly mess menu updated:");
      } catch (error) {
        return errorResult(`Failed to update mess menu: ${error.message}`);
      }
    },
  );

  server.tool(
    "get_emergencies",
    "Retrieve all tenant SOS emergency alerts and their status.",
    {},
    async () => {
      const denied = requireAdmin(user, "retrieve emergency alerts");
      if (denied) return denied;
      try {
        const alerts = await EmergencyAlert.find({});
        return jsonResult(alerts);
      } catch (error) {
        return errorResult(`Failed to retrieve emergency alerts: ${error.message}`);
      }
    },
  );

  server.tool(
    "resolve_emergency",
    "Mark an active SOS emergency alert as Resolved.",
    {
      alertId: z.string().describe("MongoDB ID of the emergency alert"),
    },
    async ({ alertId }) => {
      const denied = requireAdmin(user, "resolve emergency alerts");
      if (denied) return denied;
      try {
        const updated = await EmergencyAlert.findByIdAndUpdate(
          alertId,
          { status: "Resolved" },
          { new: true, runValidators: true },
        );
        if (!updated) {
          return errorResult("Emergency alert not found.");
        }
        return jsonResult(updated, "Emergency alert resolved:");
      } catch (error) {
        return errorResult(`Failed to resolve emergency alert: ${error.message}`);
      }
    },
  );
}

module.exports = { registerTools };
