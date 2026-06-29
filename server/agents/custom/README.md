# Custom Agents

Drop `.json` files here to define your own agents. They are automatically discovered at startup and hot-reloaded when changed.

## Schema

Each file must match this structure:

```json
{
  "id": "my-agent",
  "name": "my-agent",
  "displayName": "My Agent",
  "description": "What this agent does",
  "systemPrompt": "You are ...",
  "tools": ["read_file", "write_file"],
  "icon": "Zap",
  "maxIterations": 10
}
```

### Fields

| Field | Required | Description |
|-------|----------|-------------|
| `id` | ✅ | Unique identifier (lowercase, hyphens OK) |
| `name` | ✅ | Same as `id` |
| `displayName` | ✅ | Human-readable name shown in dashboard |
| `description` | ✅ | Short description of this agent's purpose |
| `systemPrompt` | ✅ | The full system prompt for this agent |
| `tools` | ✅ | Array of tool names this agent can use |
| `icon` | ❌ | Lucide icon name (e.g. `"Zap"`, `"Globe"`, `"Database"`) |
| `maxIterations` | ❌ | Max tool-call loops (default: 10) |

Custom agents can override built-in agents by using the same `id`.
