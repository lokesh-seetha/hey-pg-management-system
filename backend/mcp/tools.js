const { z } = require("zod");
const Room = require("../models/Room");
const Tenant = require("../models/Tenant");
const Grievance = require("../models/Grievance");
const Payment = require("../models/Payment");

function registerTools(server, user) {
  server.tool(
    "get_rooms",
    "Retrieve all room details from the HEY-PG hostel management system.",
    {},
    async () => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can retrieve all room details.",
              },
            ],
            isError: true,
          };
        }

        const rooms = await Room.find({});

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(rooms, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to retrieve rooms: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );

  // Get all tenants (Admin only)
  server.tool(
    "get_tenants",
    "Retrieve all tenant records from the HEY-PG hostel management system.",
    {},
    async () => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can retrieve tenant records.",
              },
            ],
            isError: true,
          };
        }

        const tenants = await Tenant.find({});

        const safeTenants = tenants.map((tenant) => ({
          _id: tenant._id,
          name: tenant.name,
          roomNumber: tenant.roomNumber,
          rentAmount: tenant.rentAmount,
          rentStatus: tenant.rentStatus,
          dueDate: tenant.dueDate,
          status: tenant.status,
          joinDate: tenant.joinDate,
          rentPlan: tenant.rentPlan,
        }));
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(safeTenants, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to retrieve tenants: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
  // Get all grievances (Admin only)
  server.tool(
    "get_grievances",
    "Retrieve all tenant grievances and their current status. Only administrators can use this tool.",
    {},
    async () => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can retrieve all grievances.",
              },
            ],
            isError: true,
          };
        }

        const grievances = await Grievance.find({});

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(grievances, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to retrieve grievances: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
  // Update grievance status (Admin only)
  server.tool(
    "update_grievance_status",
    "Update the status of a tenant grievance. Allowed statuses: Pending, In Progress, Resolved. Only administrators can use this tool.",
    {
      grievanceId: z.string().describe("MongoDB ID of the grievance"),
      status: z
        .enum(["Pending", "In Progress", "Resolved"])
        .describe("New grievance status"),
    },
    async ({ grievanceId, status }) => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can update grievances.",
              },
            ],
            isError: true,
          };
        }

        const updated = await Grievance.findByIdAndUpdate(
          grievanceId,
          { status },
          { new: true, runValidators: true },
        );

        if (!updated) {
          return {
            content: [
              {
                type: "text",
                text: "Grievance not found.",
              },
            ],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(updated, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to update grievance: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
  // Get all payments (Admin only)
  server.tool(
    "get_payments",
    "Retrieve payment history from the HEY-PG hostel management system. Only administrators can use this tool.",
    {},
    async () => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can retrieve payment records.",
              },
            ],
            isError: true,
          };
        }

        const payments = await Payment.find({});

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(payments, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to retrieve payments: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
  // Get dashboard summary (Admin only)
  server.tool(
    "get_dashboard_summary",
    "Retrieve overall hostel statistics, including total rooms, occupied beds, available beds, active tenants, and occupancy percentage. Only administrators can use this tool.",
    {},
    async () => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can view dashboard statistics.",
              },
            ],
            isError: true,
          };
        }

        const rooms = await Room.find({});
        const tenants = await Tenant.find({});

        const totalRooms = rooms.length;

        const totalBeds = rooms.reduce(
          (sum, room) => sum + Number(room.capacity || 0),
          0,
        );

        const occupiedBeds = rooms.reduce(
          (sum, room) => sum + Number(room.currentOccupancy || 0),
          0,
        );

        const availableBeds = totalBeds - occupiedBeds;

        const activeTenants = tenants.filter(
          (tenant) => tenant.status === "Active",
        ).length;

        const occupancyPercentage =
          totalBeds > 0
            ? Number(((occupiedBeds / totalBeds) * 100).toFixed(2))
            : 0;

        const summary = {
          totalRooms,
          totalBeds,
          occupiedBeds,
          availableBeds,
          activeTenants,
          occupancyPercentage: `${occupancyPercentage}%`,
        };

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(summary, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to retrieve dashboard summary: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
  // Get tenants with pending rent (Admin only)
  server.tool(
    "get_pending_payments",
    "Retrieve all tenants whose rent status is Unpaid, including their names, room numbers, rent amounts, and due dates. Only administrators can use this tool.",
    {},
    async () => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can view pending payments.",
              },
            ],
            isError: true,
          };
        }

        const pendingTenants = await Tenant.find({
          rentStatus: "Unpaid",
          status: "Active",
        });

        const pendingPayments = pendingTenants.map((tenant) => ({
          tenantName: tenant.name,
          roomNumber: tenant.roomNumber,
          rentAmount: tenant.rentAmount,
          dueDate: tenant.dueDate,
          rentStatus: tenant.rentStatus,
        }));

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(pendingPayments, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to retrieve pending payments: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
  // Add a new room (Admin only)
  server.tool(
    "add_room",
    "Create a new room in the HEY-PG hostel management system. Only administrators can use this tool.",
    {
      number: z.string().min(1).describe("Room number, for example 105"),
      type: z.string().min(1).describe("Room type, for example Double Sharing"),
      rent: z.number().positive().describe("Monthly rent amount"),
      capacity: z.number().int().positive().describe("Total number of beds"),
    },
    async ({ number, type, rent, capacity }) => {
      try {
        if (user.role !== "admin") {
          return {
            content: [
              {
                type: "text",
                text: "Access denied. Only administrators can create rooms.",
              },
            ],
            isError: true,
          };
        }

        const existing = await Room.find({ number });

        if (existing.length > 0) {
          return {
            content: [
              {
                type: "text",
                text: `Room ${number} already exists.`,
              },
            ],
            isError: true,
          };
        }

        const room = await Room.create({
          number,
          type,
          rent,
          capacity,
          currentOccupancy: 0,
        });

        return {
          content: [
            {
              type: "text",
              text: `Room created successfully:\n${JSON.stringify(room, null, 2)}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Failed to create room: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
}

module.exports = { registerTools };
