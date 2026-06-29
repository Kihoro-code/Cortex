import { useState, useEffect } from "react";
import { toast } from "sonner";
import { ToggleSwitch } from "../components/ui/toggle-switch";
import { motion, AnimatePresence } from "motion/react";
import {
  Server,
  ChevronRight,
  Plus,
  X,
  Trash2,
  ExternalLink,
  Shield,
  Database,
  Key,
  Bell,
  Layers,
  Settings2,
  Globe,
} from "lucide-react";

const MONO = "'IBM Plex Mono', 'Geist Mono', monospace";

// ─── Nav Sections ────────────────────────────────────────────────

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  children?: { id: string; label: string }[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "general",
    label: "General",
    icon: <Settings2 size={14} />,
    children: [
      { id: "general.profile", label: "Profile" },
      { id: "general.preferences", label: "Preferences" },
    ],
  },
  {
    id: "servers",
    label: "Connected Tools",
    icon: <Server size={14} />,
  },
  {
    id: "auth",
    label: "Authentication",
    icon: <Key size={14} />,
    children: [
      { id: "auth.tokens", label: "API Tokens" },
      { id: "auth.oauth", label: "OAuth Providers" },
    ],
  },
  {
    id: "security",
    label: "Security",
    icon: <Shield size={14} />,
  },
  {
    id: "storage",
    label: "Local Storage",
    icon: <Database size={14} />,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: <Bell size={14} />,
  },
  {
    id: "network",
    label: "Network",
    icon: <Globe size={14} />,
  },
  {
    id: "advanced",
    label: "Advanced",
    icon: <Layers size={14} />,
  },
];

// ─── MCP Server Data ─────────────────────────────────────────────

interface MCPServer {
  id: string;
  name: string;
  command: string;
  args: string[];
  status: "connected" | "disconnected" | "error";
  tools: number;
  lastPing: string;
  description: string;
}

// ─── Components ────���─────────────────────────────────────────────

function SideNav({
  activeSection,
  onSelect,
}: {
  activeSection: string;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    general: true,
    auth: false,
  });

  return (
    <nav className="w-52 shrink-0 border-r border-zinc-800/40 py-6 px-4 flex flex-col gap-0.5">
      <span
        className="text-zinc-600 px-2 mb-3"
        style={{ fontSize: "0.5625rem", fontFamily: MONO, letterSpacing: "0.1em", textTransform: "uppercase" }}
      >
        Configuration
      </span>

      {NAV_ITEMS.map((item) => {
        const isParentActive = activeSection === item.id || activeSection.startsWith(item.id + ".");
        const hasChildren = !!item.children;
        const isExpanded = expanded[item.id];

        return (
          <div key={item.id}>
            <button
              onClick={() => {
                if (hasChildren) {
                  setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                }
                onSelect(item.id);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-all active:scale-[0.98] ${
                isParentActive
                  ? "bg-zinc-800/50 text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/40"
              }`}
              style={{ fontSize: "0.8125rem" }}
            >
              <span className={isParentActive ? "text-zinc-300" : "text-zinc-600"}>{item.icon}</span>
              <span className="flex-1 text-left">{item.label}</span>
              {hasChildren && (
                <ChevronRight
                  size={12}
                  className={`text-zinc-600 transition-transform duration-200 ${isExpanded ? "rotate-90" : ""}`}
                />
              )}
            </button>

            <AnimatePresence>
              {hasChildren && isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="overflow-hidden"
                >
                  {item.children!.map((child) => (
                    <button
                      key={child.id}
                      onClick={() => onSelect(child.id)}
                      className={`w-full text-left pl-9 pr-2.5 py-1 rounded-lg transition-all active:scale-[0.98] ${
                        activeSection === child.id
                          ? "text-zinc-200 bg-zinc-800/30"
                          : "text-zinc-600 hover:text-zinc-400"
                      }`}
                      style={{ fontSize: "0.75rem" }}
                    >
                      {child.label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </nav>
  );
}

// ─── Form Input ──────────────────────────────────────────────────

function FormField({
  label,
  placeholder,
  value,
  onChange,
  error,
  mono,
  type = "text",
  actionElement,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  mono?: boolean;
  type?: string;
  actionElement?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label className="text-zinc-400" style={{ fontSize: "0.75rem" }}>
          {label}
        </label>
        {actionElement}
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`bg-zinc-900/50 border border-zinc-800/60 rounded-lg px-3 py-2 text-zinc-200 placeholder-zinc-700
          focus:outline-none focus:border-zinc-600 transition-colors ${error ? "border-rose-500/50" : ""}`}
        style={{
          fontSize: "0.8125rem",
          fontFamily: mono ? MONO : "inherit",
        }}
      />
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="text-rose-400"
            style={{ fontSize: "0.6875rem" }}
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Server Card ─────────────────────────────────────────────────

function ServerCard({ server, onRemove }: { server: MCPServer; onRemove: (id: string) => void }) {
  const isConnected = server.status === "connected";

  return (
    <div className="bg-zinc-900/40 border border-zinc-800/40 rounded-xl p-4 group transition-all hover:border-zinc-700/40 flex flex-col">
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <motion.div
            className={`w-2 h-2 rounded-full shrink-0 ${isConnected ? "bg-emerald-500" : "bg-rose-500"}`}
            animate={{
              scale: isConnected ? [1, 1.3, 1] : [1, 0.8, 1],
              opacity: isConnected ? [1, 0.6, 1] : [1, 0.5, 1],
            }}
            transition={{ duration: isConnected ? 2.5 : 3, repeat: Infinity, ease: "easeInOut" }}
          />
          <span className="text-zinc-200" style={{ fontSize: "0.875rem", fontFamily: MONO }}>
            {server.name}
          </span>
        </div>
        <button
          onClick={() => onRemove(server.id)}
          className="text-zinc-700 hover:text-rose-400 transition-colors opacity-0 group-hover:opacity-100 active:scale-90"
        >
          <Trash2 size={13} />
        </button>
      </div>

      <p className="text-zinc-500 mb-3 line-clamp-2" style={{ fontSize: "0.75rem", lineHeight: "1.5" }}>
        {server.description}
      </p>

      {/* Command */}
      <div className="bg-zinc-950/60 rounded-lg px-2.5 py-1.5 mb-3 overflow-x-auto">
        <code className="text-zinc-500 whitespace-nowrap block truncate" style={{ fontSize: "0.625rem", fontFamily: MONO }}>
          {server.command} {server.args.join(" ")}
        </code>
      </div>

      {/* Footer Stats */}
      <div className="flex items-center gap-4 mt-auto">
        <span className="text-zinc-600" style={{ fontSize: "0.625rem", fontFamily: MONO }}>
          {server.tools} tools
        </span>
        <span className="text-zinc-700" style={{ fontSize: "0.625rem", fontFamily: MONO }}>
          ping: {server.lastPing}
        </span>
        <span
          className={`ml-auto ${isConnected ? "text-emerald-600" : "text-rose-600"}`}
          style={{ fontSize: "0.625rem", fontFamily: MONO }}
        >
          {server.status}
        </span>
      </div>
    </div>
  );
}

// ─── Add Server Panel ────────────────────────────────────────────

function AddServerPanel({
  isOpen,
  onClose,
  onAdd,
}: {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (server: MCPServer) => void;
}) {
  const [name, setName] = useState("");
  const [command, setCommand] = useState("");
  const [args, setArgs] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Server name is required";
    else if (!/^[a-z0-9-]+$/.test(name)) errs.name = "Lowercase alphanumeric and hyphens only";
    if (!command.trim()) errs.command = "Command is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    onAdd({
      id: `s-${Date.now()}`,
      name: name.trim(),
      command: command.trim(),
      args: args
        .split(" ")
        .map((a) => a.trim())
        .filter(Boolean),
      status: "disconnected",
      tools: 0,
      lastPing: "pending",
      description: description.trim() || `Local MCP server: ${name}`,
    });
    setName("");
    setCommand("");
    setArgs("");
    setDescription("");
    setErrors({});
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.97 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="bg-zinc-900/70 border border-zinc-800/50 rounded-xl p-5 mb-6 backdrop-blur-sm"
        >
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-zinc-200" style={{ fontSize: "0.875rem" }}>
              Add MCP Server
            </h3>
            <button
              onClick={onClose}
              className="text-zinc-600 hover:text-zinc-300 transition-colors active:scale-90"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-x-5 gap-y-4">
            <FormField
              label="Server name"
              placeholder="my-server"
              value={name}
              onChange={setName}
              error={errors.name}
              mono
            />
            <FormField
              label="Command"
              placeholder="npx"
              value={command}
              onChange={setCommand}
              error={errors.command}
              mono
            />
            <div className="col-span-2">
              <FormField
                label="Arguments"
                placeholder="-y @modelcontextprotocol/server-example /path"
                value={args}
                onChange={setArgs}
                mono
              />
            </div>
            <div className="col-span-2">
              <FormField
                label="Description"
                placeholder="What does this server do?"
                value={description}
                onChange={setDescription}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-5">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 transition-colors active:scale-[0.97]"
              style={{ fontSize: "0.8125rem" }}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              className="px-4 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 hover:bg-white transition-all active:scale-[0.96]"
              style={{ fontSize: "0.8125rem" }}
            >
              Add Server
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Section: Connected Tools ────────────────────────────────────

function ConnectedToolsSection() {
  const [servers, setServers] = useState<MCPServer[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [loading, setLoading] = useState(true);

  // Fetch servers from backend on mount
  useEffect(() => {
    fetch("http://localhost:3001/api/servers")
      .then((res) => res.json())
      .then((data) => {
        setServers(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch servers:", err);
        setLoading(false);
      });
  }, []);

  const handleRemove = async (id: string) => {
    try {
      await fetch(`http://localhost:3001/api/servers/${id}`, { method: "DELETE" });
      setServers((prev) => prev.filter((s) => s.id !== id));
    } catch (error) {
      console.error("Failed to remove server:", error);
    }
  };

  const handleAdd = async (server: MCPServer) => {
    try {
      const res = await fetch("http://localhost:3001/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(server),
      });
      const newServer = await res.json();
      setServers((prev) => [newServer, ...prev]);
    } catch (error) {
      console.error("Failed to add server:", error);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-zinc-100" style={{ fontSize: "1.125rem" }}>
            Connected Tools
          </h2>
          <p className="text-zinc-600 mt-0.5" style={{ fontSize: "0.75rem" }}>
            Local MCP servers available to your models
          </p>
        </div>

        {!showAdd && (
          <motion.button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-zinc-800/60 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700 transition-all active:scale-[0.96]"
            style={{ fontSize: "0.8125rem" }}
            whileTap={{ scale: 0.96 }}
          >
            <Plus size={14} />
            Add Server
          </motion.button>
        )}
      </div>

      <AddServerPanel isOpen={showAdd} onClose={() => setShowAdd(false)} onAdd={handleAdd} />

      {/* Summary */}
      <div className="flex items-center gap-5 mb-5 pb-4 border-b border-zinc-800/30">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="text-zinc-500" style={{ fontSize: "0.6875rem", fontFamily: MONO }}>
            {servers.filter((s) => s.status === "connected").length} connected
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          <span className="text-zinc-500" style={{ fontSize: "0.6875rem", fontFamily: MONO }}>
            {servers.filter((s) => s.status === "disconnected").length} offline
          </span>
        </div>
        <span className="text-zinc-700" style={{ fontSize: "0.6875rem", fontFamily: MONO }}>
          {servers.reduce((a, s) => a + s.tools, 0)} total tools
        </span>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {servers.map((server) => (
          <ServerCard key={server.id} server={server} onRemove={handleRemove} />
        ))}
      </div>
    </div>
  );
}

// ─── Section: General ────────────────────────────────────────────

function GeneralSection() {
  const [displayName, setDisplayName] = useState("Local Workspace");
  const [modelId, setModelId] = useState("gemini-2.0-flash-lite");
  const [groqModelId, setGroqModelId] = useState("llama-3.3-70b-versatile");
  const [openRouterModelId, setOpenRouterModelId] = useState("google/gemma-4-31b-it:free");
  const [maxTokens, setMaxTokens] = useState("8192");
  const [timeout, setTimeout] = useState("30000");

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.displayName) setDisplayName(data.displayName);
        if (data.modelId) setModelId(data.modelId);
        if (data.groqModelId) setGroqModelId(data.groqModelId);
        if (data.openRouterModelId) setOpenRouterModelId(data.openRouterModelId);
        if (data.maxTokens) setMaxTokens(data.maxTokens);
        if (data.timeout) setTimeout(data.timeout);
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("http://localhost:3001/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, modelId, groqModelId, openRouterModelId, maxTokens, timeout }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "Failed to save");
    }
  };

  return (
    <div>
      <h2 className="text-zinc-100 mb-1" style={{ fontSize: "1.125rem" }}>
        General
      </h2>
      <p className="text-zinc-600 mb-6" style={{ fontSize: "0.75rem" }}>
        Core configuration for your MCP workspace
      </p>

      <div className="max-w-lg flex flex-col gap-5">
        <FormField label="Workspace name" value={displayName} onChange={setDisplayName} />
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Default Google AI Studio Model" value={modelId} onChange={setModelId} mono />
          <FormField label="Default Groq Model" value={groqModelId} onChange={setGroqModelId} mono />
          <div className="col-span-2">
            <FormField label="Default OpenRouter Model" value={openRouterModelId} onChange={setOpenRouterModelId} mono />
          </div>
        </div>

        <div className="border-t border-zinc-800/30 pt-5">
          <span className="text-zinc-500 block mb-4" style={{ fontSize: "0.75rem" }}>
            Request Defaults
          </span>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Max tokens" value={maxTokens} onChange={setMaxTokens} mono />
            <FormField
              label="Timeout (ms)"
              value={timeout}
              onChange={(v) => {
                setTimeout(v);
              }}
              mono
            />
          </div>
        </div>

        <div className="border-t border-zinc-800/30 pt-5">
          <span className="text-zinc-500 block mb-4" style={{ fontSize: "0.75rem" }}>
            Protocol
          </span>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="MCP version" value="1.0" onChange={() => {}} mono />
            <FormField label="Transport" value="stdio" onChange={() => {}} mono />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 hover:bg-white transition-all active:scale-[0.96]"
            style={{ fontSize: "0.8125rem" }}
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── API Keys Section ──────────────────────────────────────────────

function ApiKeysSection() {
  const [googleKey, setGoogleKey] = useState("");
  const [groqKey, setGroqKey] = useState("");
  const [openRouterKey, setOpenRouterKey] = useState("");
  const [tavilyKey, setTavilyKey] = useState("");
  const [doKey, setDoKey] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(true);
  const [groqEnabled, setGroqEnabled] = useState(true);
  const [openRouterEnabled, setOpenRouterEnabled] = useState(true);
  const [doEnabled, setDoEnabled] = useState(true);

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.googleKey) setGoogleKey(data.googleKey);
        if (data.groqKey) setGroqKey(data.groqKey);
        if (data.openRouterKey) setOpenRouterKey(data.openRouterKey);
        if (data.tavilyKey) setTavilyKey(data.tavilyKey);
        if (data.doKey) setDoKey(data.doKey);
        if (data.googleEnabled !== undefined) setGoogleEnabled(data.googleEnabled === "true");
        if (data.groqEnabled !== undefined) setGroqEnabled(data.groqEnabled === "true");
        if (data.openRouterEnabled !== undefined) setOpenRouterEnabled(data.openRouterEnabled === "true");
        if (data.doEnabled !== undefined) setDoEnabled(data.doEnabled === "true");
      });
  }, []);

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("http://localhost:3001/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          googleKey, 
          groqKey, 
          openRouterKey,
          tavilyKey,
          doKey,
          googleEnabled: googleEnabled ? "true" : "false",
          groqEnabled: groqEnabled ? "true" : "false",
          openRouterEnabled: openRouterEnabled ? "true" : "false",
          doEnabled: doEnabled ? "true" : "false",
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save");
      }
      toast.success("API keys saved");
    } catch (err: any) {
      toast.error(err.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h2 className="text-zinc-100 mb-1" style={{ fontSize: "1.125rem" }}>
        API Tokens
      </h2>
      <p className="text-zinc-600 mb-6" style={{ fontSize: "0.75rem" }}>
        Manage tokens for authenticating with AI providers
      </p>

      <div className="max-w-lg flex flex-col gap-6">
        <FormField 
          label="Google AI Studio API Key" 
          placeholder="AIzaSy..." 
          value={googleKey} 
          onChange={setGoogleKey} 
          type="password"
          mono 
          actionElement={
            <ToggleSwitch
              enabled={googleEnabled}
              onChange={() => setGoogleEnabled(!googleEnabled)}
              label={googleEnabled ? "Enabled" : "Disabled"}
            />
          }
        />
        <FormField 
          label="Groq API Key" 
          placeholder="gsk_..." 
          value={groqKey} 
          onChange={setGroqKey} 
          type="password"
          mono 
          actionElement={
            <ToggleSwitch
              enabled={groqEnabled}
              onChange={() => setGroqEnabled(!groqEnabled)}
              label={groqEnabled ? "Enabled" : "Disabled"}
            />
          }
        />
        <FormField 
          label="OpenRouter API Key" 
          placeholder="sk-or-v1-..." 
          value={openRouterKey} 
          onChange={setOpenRouterKey} 
          type="password"
          mono 
          actionElement={
            <ToggleSwitch
              enabled={openRouterEnabled}
              onChange={() => setOpenRouterEnabled(!openRouterEnabled)}
              label={openRouterEnabled ? "Enabled" : "Disabled"}
            />
          }
        />
        <FormField 
          label="Tavily API Key (Web Search)" 
          placeholder="tvly-..." 
          value={tavilyKey} 
          onChange={setTavilyKey} 
          type="password"
          mono 
        />

        {/* DigitalOcean GenAI — Minimax M1 */}
        <div className="relative">
          <div className="absolute -inset-px rounded-xl pointer-events-none"
            style={{ background: "linear-gradient(135deg, rgba(0,105,203,0.12), rgba(0,162,255,0.06))", border: "1px solid rgba(0,133,255,0.15)" }} />
          <div className="relative p-4 rounded-xl">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                style={{ background: "linear-gradient(135deg, #0069cb, #00a2ff)" }}>
                <span className="text-white font-bold" style={{ fontSize: "0.5rem" }}>DO</span>
              </div>
              <span className="text-zinc-300" style={{ fontSize: "0.8125rem" }}>DigitalOcean GenAI Platform</span>
              <span className="ml-auto text-[0.5625rem] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/15"
                style={{ fontFamily: "'Geist Mono', monospace" }}>minimax-m2.5 · 1M ctx</span>
            </div>
            <FormField 
              label="DigitalOcean Model Access Key" 
              placeholder="Your Model Access Key..." 
              value={doKey} 
              onChange={setDoKey} 
              type="password"
              mono 
              actionElement={
                <ToggleSwitch
                  enabled={doEnabled}
                  onChange={() => setDoEnabled(!doEnabled)}
                  label={doEnabled ? "Enabled" : "Disabled"}
                />
              }
            />
            <p className="mt-2 text-zinc-700" style={{ fontSize: "0.5625rem" }}>
              Uses <span style={{ fontFamily: "'Geist Mono', monospace" }}>inference.do-ai.run/v1</span> · Model locked to <span style={{ fontFamily: "'Geist Mono', monospace" }}>minimax-m2.5</span>
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 hover:bg-white transition-all active:scale-[0.96] disabled:opacity-50 disabled:active:scale-100"
            style={{ fontSize: "0.8125rem" }}
          >
            {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Component: ConfigSection ──────────────────────────────────────

function ConfigSection({ title, description, children, onSave }: { title: string; description: string; children: React.ReactNode; onSave?: () => Promise<void> | void }) {
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave();
      toast.success("Settings saved successfully");
    } catch (err: any) {
      toast.error(err.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h2 className="text-zinc-100 mb-1" style={{ fontSize: "1.125rem" }}>
        {title}
      </h2>
      <p className="text-zinc-600 mb-6" style={{ fontSize: "0.75rem" }}>
        {description}
      </p>
      
      <div className="max-w-lg flex flex-col gap-5">
        {children}
        
        {onSave && (
          <div className="flex justify-end pt-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 hover:bg-white transition-all active:scale-[0.96] disabled:opacity-50 disabled:active:scale-100"
              style={{ fontSize: "0.8125rem" }}
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Actual Implementation Sections ────────────────────────────────

function OAuthSection() {
  const [githubToken, setGithubToken] = useState("");
  const [linearToken, setLinearToken] = useState("");

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.githubToken) setGithubToken(data.githubToken);
        if (data.linearToken) setLinearToken(data.linearToken);
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("http://localhost:3001/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ githubToken, linearToken }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Failed to save");
  };

  return (
    <ConfigSection title="OAuth Providers" description="Configure OAuth flows for third-party MCP servers" onSave={handleSave}>
      <FormField label="GitHub Personal Access Token" placeholder="ghp_..." value={githubToken} onChange={setGithubToken} type="password" mono />
      <FormField label="Linear API Key" placeholder="lin_api_..." value={linearToken} onChange={setLinearToken} type="password" mono />
    </ConfigSection>
  );
}

function SecuritySection() {
  const [autoApprove, setAutoApprove] = useState("true");
  const [allowedPaths, setAllowedPaths] = useState("/home/user/projects");

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.autoApprove) setAutoApprove(data.autoApprove);
        if (data.allowedPaths) setAllowedPaths(data.allowedPaths);
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("http://localhost:3001/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ autoApprove, allowedPaths }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Failed to save");
  };

  return (
    <ConfigSection title="Security" description="Permission scoping and tool approval policies" onSave={handleSave}>
      <FormField label="Auto-approve Tool Executions" placeholder="true or false" value={autoApprove} onChange={setAutoApprove} mono />
      <FormField label="Allowed Filesystem Paths (comma separated)" placeholder="/path/to/project1, /path/to/project2" value={allowedPaths} onChange={setAllowedPaths} mono />
    </ConfigSection>
  );
}

function StorageSection() {
  const [dbPath, setDbPath] = useState("./cortex.db");
  const [cacheExpiry, setCacheExpiry] = useState("7");

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.dbPath) setDbPath(data.dbPath);
        if (data.cacheExpiry) setCacheExpiry(data.cacheExpiry);
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("http://localhost:3001/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dbPath, cacheExpiry }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Failed to save");
  };

  return (
    <ConfigSection title="Local Storage" description="Manage local data, caches, and conversation history" onSave={handleSave}>
      <FormField label="Database Path" placeholder="./cortex.db" value={dbPath} onChange={setDbPath} mono />
      <FormField label="Cache Expiry (Days)" placeholder="7" value={cacheExpiry} onChange={setCacheExpiry} mono />
    </ConfigSection>
  );
}

function NotificationsSection() {
  const [notifyErrors, setNotifyErrors] = useState("true");
  const [notifyComplete, setNotifyComplete] = useState("false");

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.notifyErrors) setNotifyErrors(data.notifyErrors);
        if (data.notifyComplete) setNotifyComplete(data.notifyComplete);
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("http://localhost:3001/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notifyErrors, notifyComplete }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Failed to save");
  };

  return (
    <ConfigSection title="Notifications" description="Configure alerts for server status changes and errors" onSave={handleSave}>
      <FormField label="Notify on Agent Errors" placeholder="true or false" value={notifyErrors} onChange={setNotifyErrors} mono />
      <FormField label="Notify on Task Complete" placeholder="true or false" value={notifyComplete} onChange={setNotifyComplete} mono />
    </ConfigSection>
  );
}

function NetworkSection() {
  const [proxyUrl, setProxyUrl] = useState("");
  const [corsOrigins, setCorsOrigins] = useState("*");

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.proxyUrl) setProxyUrl(data.proxyUrl);
        if (data.corsOrigins) setCorsOrigins(data.corsOrigins);
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("http://localhost:3001/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proxyUrl, corsOrigins }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Failed to save");
  };

  return (
    <ConfigSection title="Network" description="Proxy, timeout, and transport configuration" onSave={handleSave}>
      <FormField label="HTTP Proxy URL" placeholder="http://localhost:8080" value={proxyUrl} onChange={setProxyUrl} mono />
      <FormField label="CORS Allowed Origins" placeholder="*" value={corsOrigins} onChange={setCorsOrigins} mono />
    </ConfigSection>
  );
}

function AdvancedSection() {
  const [debugMode, setDebugMode] = useState("false");
  const [experimentalMode, setExperimentalMode] = useState("false");

  useEffect(() => {
    fetch("http://localhost:3001/api/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.debugMode) setDebugMode(data.debugMode);
        if (data.experimentalMode) setExperimentalMode(data.experimentalMode);
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("http://localhost:3001/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ debugMode, experimentalMode }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Failed to save");
  };

  return (
    <ConfigSection title="Advanced" description="Debug flags, experimental features, and raw config" onSave={handleSave}>
      <FormField label="Enable verbose debug logging" placeholder="true or false" value={debugMode} onChange={setDebugMode} mono />
      <FormField label="Enable experimental agents" placeholder="true or false" value={experimentalMode} onChange={setExperimentalMode} mono />
    </ConfigSection>
  );
}

// ─── Page ────────────────────────────────────────────────────────

export function SettingsPage() {
  const [activeSection, setActiveSection] = useState("servers");

  const renderContent = () => {
    switch (activeSection) {
      case "general":
      case "general.profile":
      case "general.preferences":
        return <GeneralSection />;
      case "servers":
        return <ConnectedToolsSection />;
      case "auth":
      case "auth.tokens":
        return <ApiKeysSection />;
      case "auth.oauth":
        return <OAuthSection />;
      case "security":
        return <SecuritySection />;
      case "storage":
        return <StorageSection />;
      case "notifications":
        return <NotificationsSection />;
      case "network":
        return <NetworkSection />;
      case "advanced":
        return <AdvancedSection />;
      default:
        return <ConnectedToolsSection />;
    }
  };

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      <SideNav activeSection={activeSection} onSelect={setActiveSection} />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-8 py-8">
          {renderContent()}
        </div>
      </div>
    </div>
  );
}