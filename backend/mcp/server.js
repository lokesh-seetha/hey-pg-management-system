const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");

const {
  StreamableHTTPServerTransport,
} = require("@modelcontextprotocol/sdk/server/streamableHttp.js");

const { registerTools } = require("./tools");

async function handleMcpRequest(req, res) {
  const server = new McpServer({
    name: "hey-pg-mcp-server",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  // Register tools for the authenticated user
  registerTools(server, req.user);

  await server.connect(transport);

  // Process the incoming MCP request
  await transport.handleRequest(req, res, req.body);
}

module.exports = { handleMcpRequest };
