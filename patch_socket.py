import re

with open("dashboard/src/app/socket.tsx", "r") as f:
    content = f.read()

# Update CortexState interface
old_iface = """  // Actions
  runTask: (prompt: string) => void;
}"""
new_iface = """  // Actions
  runTask: (prompt: string, overrideTaskId?: string) => void;
  activeTaskId: string | null;
  setActiveTaskId: (id: string | null) => void;
  loadThreadMessages: (messages: string[]) => void;
}"""
content = content.replace(old_iface, new_iface)

# Update defaultState
old_default = """  runTask: () => {},
};"""
new_default = """  runTask: () => {},
  activeTaskId: null,
  setActiveTaskId: () => {},
  loadThreadMessages: () => {},
};"""
content = content.replace(old_default, new_default)

# Update CortexProvider state
old_state = """  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [stats, setStats] = useState<RunStats | null>(null);"""
new_state = """  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [stats, setStats] = useState<RunStats | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);"""
content = content.replace(old_state, new_state)

# Update runTask definition
old_runtask = """  const runTask = useCallback((prompt: string) => {
    // Clear previous run data
    setProgressMessages([]);
    setTraceHistory([]);
    setCheckpoints([]);
    setToolCalls([]);
    setStats(null);
    setIsRunning(true);
    setActiveAgent("router");

    socket.emit("run_task", { taskId: Date.now().toString(), prompt });
  }, []);"""
new_runtask = """  const loadThreadMessages = useCallback((messages: string[]) => {
    setProgressMessages(messages.map((m, i) => ({ node: 'history', message: m, timestamp: Date.now() - 1000 + i })));
    setTraceHistory([]);
    setCheckpoints([]);
    setToolCalls([]);
    setStats(null);
  }, []);

  const runTask = useCallback((prompt: string, overrideTaskId?: string) => {
    const idToUse = overrideTaskId || activeTaskId || Date.now().toString();
    if (!overrideTaskId && !activeTaskId) setActiveTaskId(idToUse);
    setIsRunning(true);
    setActiveAgent("router");
    socket.emit("run_task", { taskId: idToUse, prompt });
  }, [activeTaskId]);"""
content = content.replace(old_runtask, new_runtask)

# Update provider value
old_val = """        toolCalls,
        stats,
        runTask,
      }}"""
new_val = """        toolCalls,
        stats,
        runTask,
        activeTaskId,
        setActiveTaskId,
        loadThreadMessages,
      }}"""
content = content.replace(old_val, new_val)

with open("dashboard/src/app/socket.tsx", "w") as f:
    f.write(content)

