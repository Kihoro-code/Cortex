import { ChatPanel } from "../components/chat-panel";
import { BentoVisualizer } from "../components/bento-visualizer";

export function OrchestratorPage() {
  return (
    <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
      {/* Chat Panel — 40% */}
      <div className="w-full lg:w-[40%] h-[45%] lg:h-full border-b lg:border-b-0 lg:border-r border-white/[0.06] flex flex-col">
        <ChatPanel />
      </div>
      {/* Bento Grid Visualizer — 60% */}
      <div className="w-full lg:w-[60%] h-[55%] lg:h-full flex flex-col">
        <BentoVisualizer />
      </div>
    </div>
  );
}
