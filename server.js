import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { AGENTS, PILLARS } from "./agents/definitions.js";
import { clientConfigured, AGENT_MODEL } from "./agents/client.js";
import { runPillar, runSingleAgent } from "./orchestrator.js";
import { store } from "./store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

// Health / status — lets you confirm the key and DB are wired
app.get("/api/status", (req, res) => {
  res.json({
    ok: true,
    apiKeyConfigured: clientConfigured(),
    model: AGENT_MODEL,
    storage: store.kind,
    agentCount: Object.keys(AGENTS).length,
  });
});

// List all agents, grouped for the UI
app.get("/api/agents", (req, res) => {
  const byLayer = { executive: [], content: [], enabling: [] };
  for (const a of Object.values(AGENTS)) {
    byLayer[a.layer].push({ id: a.id, code: a.code, name: a.name, action: Boolean(a.action), pillar: a.pillar || null, role_kind: a.role_kind || null });
  }
  res.json({ layers: byLayer, pillars: PILLARS });
});

// Run a whole content pillar end-to-end (streamed via Server-Sent Events)
app.get("/api/run-pillar", async (req, res) => {
  const { pillar, topic } = req.query;
  if (!pillar || !topic) return res.status(400).json({ error: "pillar and topic are required" });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await runPillar(String(pillar), String(topic), (step) => send("step", step));
    send("done", { ok: true });
  } catch (e) {
    send("error", { message: e.message });
  } finally {
    res.end();
  }
});

// Run a single agent on a free-text task
app.post("/api/run-agent", async (req, res) => {
  const { agentId, task } = req.body || {};
  if (!agentId) return res.status(400).json({ error: "agentId is required" });
  try {
    const result = await runSingleAgent(agentId, task);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Recent history
app.get("/api/history", async (req, res) => {
  try {
    const rows = await store.recentRuns(Number(req.query.limit) || 50);
    res.json({ runs: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Academy agent system listening on port ${port}`);
  console.log(`API key configured: ${clientConfigured()} | storage: ${store.kind} | model: ${AGENT_MODEL}`);
});
