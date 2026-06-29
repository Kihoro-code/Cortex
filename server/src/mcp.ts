import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

// Helper function to convert JSON Schema to Zod
function jsonSchemaToZod(schema: any): z.ZodTypeAny {
  if (!schema || typeof schema !== "object") return z.any();

  // If it's just a ref or no type, return any
  if (!schema.type && !schema.properties) return z.any();

  let zodSchema: z.ZodTypeAny = z.any();

  switch (schema.type) {
    case "string":
      zodSchema = z.string();
      break;
    case "number":
    case "integer":
      zodSchema = z.number();
      break;
    case "boolean":
      zodSchema = z.boolean();
      break;
    case "array":
      if (schema.items) {
        zodSchema = z.array(jsonSchemaToZod(schema.items));
      } else {
        zodSchema = z.array(z.any());
      }
      break;
    case "object":
      if (schema.properties) {
        const shape: Record<string, z.ZodTypeAny> = {};
        for (const [key, propSchema] of Object.entries(schema.properties)) {
          let fieldSchema = jsonSchemaToZod(propSchema);
          
          if ((propSchema as any).description) {
            fieldSchema = fieldSchema.describe((propSchema as any).description);
          }
          
          if (!schema.required?.includes(key)) {
            fieldSchema = fieldSchema.optional();
          }
          
          shape[key] = fieldSchema;
        }
        zodSchema = z.object(shape);
      } else {
        zodSchema = z.record(z.string(), z.any());
      }
      break;
    default:
      zodSchema = z.any();
  }

  return zodSchema;
}

export class MCPConnector {
  private client: Client;
  private transport: StdioClientTransport | null = null;

  constructor(private name: string, private command: string, private args: string[] = []) {
    this.client = new Client(
      { name: `cortex-${name}-client`, version: "1.0.0" },
      { capabilities: {} }
    );
  }

  async connect() {
    this.transport = new StdioClientTransport({
      command: this.command,
      args: this.args,
    });
    
    await this.client.connect(this.transport);
    console.log(`[MCP] Connected to ${this.name} server.`);
  }

  async disconnect() {
    if (this.transport) {
      await this.transport.close();
    }
  }

  async getLangChainTools() {
    const { tools } = await this.client.listTools();
    
    return tools.map((mcpTool) => {
      // Map MCP JSON Schema to LangChain dynamic structured tool
      let toolSchema: z.ZodTypeAny = z.any();
      
      try {
        if (mcpTool.inputSchema) {
          toolSchema = jsonSchemaToZod(mcpTool.inputSchema);
        }
      } catch (err) {
        console.error(`[MCP] Failed to parse schema for tool ${mcpTool.name}, falling back to z.any()`, err);
      }

      return tool(
        async (input: any) => {
          console.log(`[MCP] Calling tool ${mcpTool.name} with params:`, input);
          const result = await this.client.callTool({
            name: mcpTool.name,
            arguments: input,
          });
          
          if (result.isError) {
            throw new Error(`[MCP] Tool error: ${JSON.stringify(result.content)}`);
          }
          
          return JSON.stringify(result.content);
        },
        {
          name: mcpTool.name.replace(/[^a-zA-Z0-9_-]/g, "_"),
          description: mcpTool.description || `MCP Tool: ${mcpTool.name}`,
          schema: toolSchema,
        }
      );
    });
  }
}
