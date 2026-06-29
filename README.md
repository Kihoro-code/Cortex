# Cortex

Cortex is an advanced AI orchestration dashboard and autonomous agent framework designed to execute complex software engineering, research, and technical writing tasks. Built on top of LangGraph and the Model Context Protocol (MCP), it routes user directives through a specialized network of micro-agents (Planner, Coder, Researcher, Writer) to autonomously manipulate the local filesystem, perform web searches, and synthesize information. Cortex provides a real-time, WebSocket-driven UI for observing agent thought processes, tracing tool executions, and maintaining persistent conversation threads.

## Architecture

Cortex utilizes a multi-agent routing system to handle specific domains of work securely and efficiently.

![Agent Architecture](./AGENT-ARCHTECTURE.svg)

![Micro Agents Configuration](./micro_agents_config.svg)

## Quickstart

### Prerequisites
- Node.js (v18+)
- npm

### 1. Clone and Setup

```bash
# Clone the repository
git clone <repo-url>
cd Cortex

# Setup Backend
cd server
npm install
npx prisma generate
npx prisma db push

# Setup Frontend
cd ../dashboard
npm install
```

### 2. Environment Variables

Create a `.env` file in the `server/` directory.

> **Note:** API keys can also be configured directly through the Cortex Dashboard UI once running.

```env
# Server Port
PORT=3001

# Prisma Database URL (SQLite is used by default)
DATABASE_URL="file:./dev.db"

# API Keys for AI Providers (Required: At least one)
GOOGLE_API_KEY="your_google_ai_studio_key"
GROQ_API_KEY="your_groq_api_key"
OPENROUTER_API_KEY="your_openrouter_api_key"

# Optional: For the Researcher Agent Web Search Tool
TAVILY_API_KEY="your_tavily_search_api_key"
```

### 3. Run the Application

You will need two terminal windows to run Cortex locally.

**Terminal 1 (Backend):**
```bash
cd server
npm run dev
```

**Terminal 2 (Frontend):**
```bash
cd dashboard
npm run dev
```

Navigate to `http://localhost:5173` (or the port provided by Vite) in your browser to access the Cortex dashboard.
