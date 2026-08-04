// Self-check: validates structure and wiring WITHOUT calling the API.
// Run with: node scripts/selfcheck.js
// Exits non-zero on any failure so it can gate a deploy.

import { AGENTS, PILLARS, LAYER_ORDER, buildSystemPrompt, NO_INVENTION, APPROVAL } from "../src/agents/definitions.js";

let failures = 0;
const fail = (msg) => { console.error("  ✗ " + msg); failures++; };
const pass = (msg) => console.log("  ✓ " + msg);

console.log("\n== Agent registry ==");
const ids = Object.keys(AGENTS);
if (ids.length === 16) pass(`16 agents defined`);
else fail(`expected 16 agents, found ${ids.length}`);

// Every agent has required fields
for (const [id, a] of Object.entries(AGENTS)) {
  if (a.id !== id) fail(`agent key ${id} does not match its .id (${a.id})`);
  for (const field of ["code", "name", "layer", "role", "task"]) {
    if (!a[field]) fail(`agent ${id} missing field: ${field}`);
  }
  if (!LAYER_ORDER.includes(a.layer)) fail(`agent ${id} has unknown layer: ${a.layer}`);
}
pass("all agents have required fields");

// Codes are unique
const codes = Object.values(AGENTS).map((a) => a.code);
if (new Set(codes).size === codes.length) pass("all agent codes unique");
else fail("duplicate agent codes found");

console.log("\n== Content pillars ==");
if (PILLARS.length === 4) pass("4 content pillars");
else fail(`expected 4 pillars, found ${PILLARS.length}`);

for (const p of PILLARS) {
  if (!AGENTS[p.researcher]) fail(`pillar ${p.name} references missing researcher ${p.researcher}`);
  if (!AGENTS[p.writer]) fail(`pillar ${p.name} references missing writer ${p.writer}`);
  if (AGENTS[p.researcher] && AGENTS[p.researcher].role_kind !== "researcher") fail(`${p.researcher} is not marked role_kind researcher`);
  if (AGENTS[p.writer] && AGENTS[p.writer].role_kind !== "writer") fail(`${p.writer} is not marked role_kind writer`);
}
if (AGENTS.qa) pass("QA agent present for pillar workflows");
else fail("QA agent missing");

console.log("\n== Sourcing & approval discipline ==");
// Every system prompt must embed the no-inventions clause
let allHaveNoInvention = true;
for (const a of Object.values(AGENTS)) {
  const prompt = buildSystemPrompt(a);
  if (!prompt.includes("ABSOLUTE SOURCING DISCIPLINE")) { allHaveNoInvention = false; fail(`agent ${a.id} prompt missing sourcing discipline`); }
  if (a.action && !prompt.includes("HUMAN-APPROVAL GATE")) fail(`action agent ${a.id} prompt missing approval gate`);
  if (!a.action && prompt.includes("HUMAN-APPROVAL GATE")) fail(`non-action agent ${a.id} wrongly has approval gate`);
}
if (allHaveNoInvention) pass("every agent prompt embeds the no-inventions clause");

// Action agents are exactly the intended set
const actionAgents = Object.values(AGENTS).filter((a) => a.action).map((a) => a.id).sort();
const expectedActions = ["counsel", "finance", "hr", "logistics", "procurement"].sort();
if (JSON.stringify(actionAgents) === JSON.stringify(expectedActions)) pass("action agents are exactly: " + expectedActions.join(", "));
else fail(`action agents mismatch. got: ${actionAgents.join(", ")}`);

console.log("\n== Prompt sanity ==");
const sample = buildSystemPrompt(AGENTS.int_res);
if (sample.length > 200 && sample.includes("Intelligence Researcher")) pass("sample prompt assembles correctly");
else fail("sample prompt looks malformed");

console.log("\n== Result ==");
if (failures === 0) {
  console.log("  ALL CHECKS PASSED\n");
  process.exit(0);
} else {
  console.error(`  ${failures} CHECK(S) FAILED\n`);
  process.exit(1);
}
