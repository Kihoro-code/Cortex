import { buildGraph } from "./src/agent.js";

async function test() {
  console.log("Building graph...");
  const graph = buildGraph();
  
  console.log("Streaming graph...");
  const stream = await graph.stream(
    { messages: ["Hello, what can you do?"] },
    { configurable: { thread_id: "123" } }
  );

  for await (const chunk of stream) {
    console.log(chunk);
  }
}

test().catch(console.error);
