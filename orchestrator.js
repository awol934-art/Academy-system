import { AGENTS, PILLARS, buildSystemPrompt } from "./agents/definitions.js";
import { runAgentTurn } from "./agents/client.js";
import { store } from "./store.js";

// Run one content pillar end-to-end: Researcher -> Content Writer -> QA.
// Each step's output is handed to the next as input (the "agents talking").
export async function runPillar(pillarName, topic, onStep = () => {}) {
  const pillar = PILLARS.find((p) => p.name === pillarName);
  if (!pillar) throw new Error(`Unknown pillar: ${pillarName}`);

  const researcher = AGENTS[pillar.researcher];
  const writer = AGENTS[pillar.writer];
  const qa = AGENTS.qa;

  // 1) Researcher — searches and builds a sourced brief
  onStep({ agent: researcher.id, status: "running" });
  const briefRes = await runAgentTurn(
    buildSystemPrompt(researcher),
    `Course topic: ${topic}\n\nProduce the sourced threat-and-context brief.`,
    { search: true }
  );
  await store.saveRun({ kind: "pillar-step", agent_id: researcher.id, pillar: pillarName, topic, input: topic, output: briefRes.text, citations: briefRes.citations, status: "done" });
  onStep({ agent: researcher.id, status: "done", output: briefRes.text, citations: briefRes.citations, usedSearch: briefRes.usedSearch });

  // 2) Content Writer — receives the brief (handoff)
  onStep({ agent: writer.id, status: "running" });
  const moduleRes = await runAgentTurn(
    buildSystemPrompt(writer),
    `Here is the Researcher's sourced brief. Build the instructor course module from it, respecting every [UNVERIFIED] flag.\n\n=== RESEARCHER BRIEF ===\n${briefRes.text}`,
    { search: false }
  );
  await store.saveRun({ kind: "pillar-step", agent_id: writer.id, pillar: pillarName, topic, input: briefRes.text, output: moduleRes.text, citations: moduleRes.citations, status: "done" });
  onStep({ agent: writer.id, status: "done", output: moduleRes.text, citations: moduleRes.citations });

  // 3) QA — receives module + original brief (handoff), decides
  onStep({ agent: qa.id, status: "running" });
  const qaRes = await runAgentTurn(
    buildSystemPrompt(qa),
    `Review this module against the original brief and ICD 203. Focus first on sourcing integrity.\n\n=== ORIGINAL BRIEF ===\n${briefRes.text}\n\n=== MODULE ===\n${moduleRes.text}`,
    { search: false }
  );
  await store.saveRun({ kind: "pillar-step", agent_id: qa.id, pillar: pillarName, topic, input: moduleRes.text, output: qaRes.text, citations: qaRes.citations, status: "done" });
  onStep({ agent: qa.id, status: "done", output: qaRes.text, citations: qaRes.citations });

  return {
    brief: briefRes.text,
    module: moduleRes.text,
    qa: qaRes.text,
  };
}

// Run a single agent (executive or enabling) on a free-text task.
export async function runSingleAgent(agentId, task) {
  const agent = AGENTS[agentId];
  if (!agent) throw new Error(`Unknown agent: ${agentId}`);

  const res = await runAgentTurn(
    buildSystemPrompt(agent),
    task || agent.task,
    { search: agent.layer !== "content" ? true : true }
  );

  const status = agent.action ? "awaiting-approval" : "done";
  await store.saveRun({ kind: "single-agent", agent_id: agent.id, input: task || agent.task, output: res.text, citations: res.citations, status });

  return { output: res.text, citations: res.citations, usedSearch: res.usedSearch, action: Boolean(agent.action), status };
}
