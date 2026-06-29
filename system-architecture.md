# System Architecture

```mermaid
flowchart LR
    User((("User")))

    subgraph Frontend["Web UI"]
        direction TB
        UI1["Dashboard"]
        UI2["Agent Monitor"]
        UI3["Config Panel"]
    end

    subgraph Core["Cortex Engine"]
        direction TB
        subgraph Router["Router"]
            R1["LLM Classifier"]
            R2["Task Decomposer"]
        end
        subgraph Orch["Orchestrator"]
            O1["Parallel Scheduler"]
            O2["Context Curator"]
            O3["Output Synthesizer"]
        end
    end

    subgraph Agents["Agents"]
        direction TB
        A1["Code"]
        A2["Plan"]
        A3["Research"]
        A4["Write"]
    end

    subgraph External["External Services"]
        direction TB
        subgraph LLMs["LLM APIs"]
            L1["OpenAI"]
            L2["Anthropic"]
            L3["Gemini"]
        end
        subgraph Mem["Memory"]
            M1["Pinecone"]
        end
    end

    User --> Frontend
    Frontend <-->|WebSocket| Core
    Router --> Orch
    Orch --> Agents
    Agents --> LLMs
    Agents <--> Mem

    style Frontend fill:#dbeafe,stroke:#2563eb
    style Core fill:#f3e8ff,stroke:#7c3aed
    style Router fill:#e9d5ff,stroke:#8b5cf6
    style Orch fill:#c4b5fd,stroke:#6d28d9
    style Agents fill:#dcfce7,stroke:#16a34a
    style External fill:#fce7f3,stroke:#db2777
    style LLMs fill:#fbcfe8,stroke:#ec4899
    style Mem fill:#fecdd3,stroke:#f43f5e
```
