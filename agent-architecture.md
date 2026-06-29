# Agent Architecture

```mermaid
flowchart LR
    subgraph AgentPool["Micro-Agent Pool"]
        direction TB
        A1["Code Generator<br/>─────────────<br/>PyTorch • Debug<br/>Explanation"]
        A2["Planner<br/>─────────────<br/>Task Split • Schedule<br/>Dependencies"]
        A3["Research<br/>─────────────<br/>Web Search • Docs<br/>Data Analysis"]
        A4["Writer<br/>─────────────<br/>Summarize • Synthesize<br/>Edit & Polish"]
    end

    subgraph Config["Per-Agent Config"]
        direction TB
        C1[/"LLM Model"/]
        C2[/"API Key"/]
        C3[/"System Prompt"/]
    end

    subgraph Execution["Execution Pipeline"]
        direction TB
        E1["Context Inject"]
        E2["Prompt Build"]
        E3["LLM Call"]
        E4["Parse Response"]
        E1 --> E2 --> E3 --> E4
    end

    subgraph Events["WebSocket Events"]
        direction TB
        EV1(("started"))
        EV2(("progress"))
        EV3(("complete"))
    end

    AgentPool --> Config --> Execution --> Events

    style A1 fill:#4ade80,stroke:#166534,color:#000
    style A2 fill:#60a5fa,stroke:#1e40af,color:#000
    style A3 fill:#f472b6,stroke:#9d174d,color:#000
    style A4 fill:#fbbf24,stroke:#92400e,color:#000
    style Config fill:#f1f5f9,stroke:#475569
    style Execution fill:#e0e7ff,stroke:#4338ca
    style Events fill:#fef3c7,stroke:#d97706
```
