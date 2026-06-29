import re

with open("server/src/index.ts", "r") as f:
    content = f.read()

# Add PrismaClient import and init
prisma_import = "import { PrismaClient } from '@prisma/client';\nconst prisma = new PrismaClient();\n"
content = content.replace("import { z } from \"zod\";\n", "import { z } from \"zod\";\n" + prisma_import)

# Add GET /api/threads
threads_api = """
app.get('/api/threads', async (_req, res) => {
  try {
    const threads = await prisma.thread.findMany({ orderBy: { updatedAt: 'desc' } });
    res.json(threads);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
"""
content = content.replace("app.get('/health', (_req, res) => {", threads_api + "\napp.get('/health', (_req, res) => {")

# Update run_task handler
run_task_old = """  socket.on('run_task', async (payload: { taskId: string; prompt: string }) => {
    console.log(`[Socket] Starting task: ${payload.taskId} — "${payload.prompt}"`);

    // Reset trace for this run
    traceHistory.length = 0;
    traceCounter = 0;

    const startTime = Date.now();
    const graph = buildGraph();

    try {
      // Init checkpoint
      const initTrace = pushTrace('mcp.init', 'success', 3, 0, 0);
      socket.emit('trace:checkpoint', initTrace);

      socket.emit('agent:started', { activeAgent: 'router', taskId: payload.taskId });

      const stream = await graph.stream(
        { messages: [payload.prompt] },
        { configurable: { thread_id: payload.taskId } }
      );"""

run_task_new = """  socket.on('run_task', async (payload: { taskId: string; prompt: string }) => {
    console.log(`[Socket] Starting task: ${payload.taskId} — "${payload.prompt}"`);

    // Reset trace for this run
    traceHistory.length = 0;
    traceCounter = 0;

    const startTime = Date.now();
    const graph = buildGraph();

    try {
      let thread = await prisma.thread.findUnique({ where: { id: payload.taskId } });
      let currentState: any = { messages: [], toolCalls: [], tokens: 0 };

      if (thread) {
        if (thread.state) {
          try {
            currentState = JSON.parse(thread.state);
          } catch (e) {}
        }
        await prisma.thread.update({
          where: { id: payload.taskId },
          data: { updatedAt: new Date() }
        });
      } else {
        const title = payload.prompt.slice(0, 50) + (payload.prompt.length > 50 ? '...' : '');
        thread = await prisma.thread.create({
          data: {
            id: payload.taskId,
            title,
            state: JSON.stringify(currentState)
          }
        });
      }

      currentState.messages.push(payload.prompt);

      // Init checkpoint
      const initTrace = pushTrace('mcp.init', 'success', 3, 0, 0);
      socket.emit('trace:checkpoint', initTrace);

      socket.emit('agent:started', { activeAgent: 'router', taskId: payload.taskId });

      const stream = await graph.stream(
        currentState,
        { configurable: { thread_id: payload.taskId } }
      );"""

content = content.replace(run_task_old, run_task_new)

# Update state tracking inside the loop and saving to db
loop_old = """      for await (const chunk of stream) {
        // LangGraph chunks are keyed by node name: { router: { ... } } or { planner: { ... } }
        const nodeNames = Object.keys(chunk);
        for (const nodeName of nodeNames) {
          const nodeData = (chunk as any)[nodeName];
          if (!nodeData) continue;

          const elapsed = Date.now() - startTime;"""

loop_new = """      for await (const chunk of stream) {
        // LangGraph chunks are keyed by node name: { router: { ... } } or { planner: { ... } }
        const nodeNames = Object.keys(chunk);
        for (const nodeName of nodeNames) {
          const nodeData = (chunk as any)[nodeName];
          if (!nodeData) continue;
          
          if (nodeData.messages) currentState.messages = currentState.messages.concat(nodeData.messages);
          if (nodeData.toolCalls) currentState.toolCalls = currentState.toolCalls.concat(nodeData.toolCalls);
          if (nodeData.tokens) currentState.tokens += nodeData.tokens;
          if (nodeData.activeAgent) currentState.activeAgent = nodeData.activeAgent;
          if (nodeData.status) currentState.status = nodeData.status;

          const elapsed = Date.now() - startTime;"""

content = content.replace(loop_old, loop_new)

# Add db save at the end of successful run
save_old = """      // Emit full stats for the stats panel
      socket.emit('stats:update', {
        totalLatency: totalDuration,"""

save_new = """      await prisma.thread.update({
        where: { id: payload.taskId },
        data: { state: JSON.stringify(currentState) }
      });

      // Emit full stats for the stats panel
      socket.emit('stats:update', {"""

content = content.replace(save_old, save_new)

with open("server/src/index.ts", "w") as f:
    f.write(content)

