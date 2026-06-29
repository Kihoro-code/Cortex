import { createBrowserRouter } from "react-router";
import { AppShell } from "./components/app-shell";
import { OrchestratorPage } from "./pages/orchestrator";
import { DebuggerPage } from "./pages/debugger";
import { SettingsPage } from "./pages/settings";
import MemoryPage from "./pages/memory";
import KnowledgePage from "./pages/knowledge";
import PlansPage from "./pages/plans";
import SessionsPage from "./pages/sessions";
import SchedulerPage from "./pages/scheduler";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: AppShell,
    children: [
      { index: true, Component: OrchestratorPage },
      { path: "debug", Component: DebuggerPage },
      { path: "memory", Component: MemoryPage },
      { path: "knowledge", Component: KnowledgePage },
      { path: "plans", Component: PlansPage },
      { path: "sessions", Component: SessionsPage },
      { path: "scheduler", Component: SchedulerPage },
      { path: "settings", Component: SettingsPage },
    ],
  },
]);