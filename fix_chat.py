import re

with open("dashboard/src/app/components/chat-panel.tsx", "r") as f:
    content = f.read()

old = """          // Update socket state for tool calls or trace if needed, just progress is enough
          loadThreadMessages(state.messages || []);"""
new = """          // Update socket state for tool calls or trace if needed, just progress is enough
          loadThreadMessages((state.messages || []).map((m: any) => typeof m === 'string' ? m : JSON.stringify(m)));"""

content = content.replace(old, new)

with open("dashboard/src/app/components/chat-panel.tsx", "w") as f:
    f.write(content)

