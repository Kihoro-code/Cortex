# Technology Stack

```mermaid
flowchart LR
    subgraph Backend["BACKEND"]
        direction TB
        B1["TypeScript"]
        B2["Node.js"]
        B3["Express.js"]
        B4["Socket.io"]
        B5["REST API"]
    end

    subgraph Frontend["FRONTEND"]
        direction TB
        F1["Figma Make"]
        F2["React"]
        F3["Tailwind CSS"]
        F4["Real-time UI"]
    end

    subgraph AI["AI / ML"]
        direction TB
        A1["OpenAI API"]
        A2["Anthropic Claude"]
        A3["Per-agent LLM"]
        A4["LLM Routing"]
    end

    subgraph Data["DATABASE & MEMORY"]
        direction TB
        D1["Pinecone"]
        D2["PostgreSQL"]
        D3["SuperMemory"]
    end

    subgraph Infra["INFRASTRUCTURE"]
        direction TB
        I1["Docker"]
        I2["Railway / Vercel"]
        I3["GitHub Actions"]
    end

    subgraph Tools["TOOLS"]
        direction TB
        T1["pnpm"]
        T2["ESLint + Prettier"]
        T3["Vitest"]
    end

    Frontend --> Backend
    Backend --> AI
    Backend <--> Data
    Backend -.-> Infra
    Tools -.-> Backend

    style Backend fill:#fef3c7,stroke:#d97706
    style Frontend fill:#dbeafe,stroke:#2563eb
    style AI fill:#dcfce7,stroke:#16a34a
    style Data fill:#fce7f3,stroke:#db2777
    style Infra fill:#e0e7ff,stroke:#6366f1
    style Tools fill:#f1f5f9,stroke:#64748b
```

## Key Dependencies

```
openai  @anthropic-ai/sdk  socket.io  @pinecone-database/pinecone  pg  zod  express
```
