import Anthropic from "@anthropic-ai/sdk";

// The API key is read from the environment — never hardcoded.
// You set ANTHROPIC_API_KEY in Railway's Variables section.
const apiKey = process.env.ANTHROPIC_API_KEY;

let client = null;
if (apiKey) {
  client = new Anthropic({ apiKey });
}

const MODEL = process.env.AGENT_MODEL || "claude-sonnet-4-5";
const MAX_TOKENS = Number(process.env.AGENT_MAX_TOKENS || 2000);

/**
 * Run one agent turn with real web search enabled.
 * @param {string} systemPrompt - the assembled agent system prompt
 * @param {string} userContent - the task/input for this turn
 * @param {object} opts - { search: boolean }
 * @returns {Promise<{text: string, citations: Array, usedSearch: boolean}>}
 */
export async function runAgentTurn(systemPrompt, userContent, opts = {}) {
  if (!client) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it in Railway → your service → Variables, then redeploy."
    );
  }

  const useSearch = opts.search !== false; // default: search on

  const tools = useSearch
    ? [{ type: "web_search_20250305", name: "web_search", max_uses: Number(process.env.SEARCH_MAX_USES || 5) }]
    : undefined;

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system: systemPrompt,
    tools,
    messages: [{ role: "user", content: userContent }],
  });

  // Extract text blocks
  const text = message.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n");

  // Extract citations from any text blocks that carry them
  const citations = [];
  for (const block of message.content) {
    if (block.type === "text" && Array.isArray(block.citations)) {
      for (const c of block.citations) {
        if (c.url || c.title) {
          citations.push({ title: c.title || null, url: c.url || null });
        }
      }
    }
  }

  // Detect whether search actually ran
  const usedSearch = message.content.some(
    (b) => b.type === "server_tool_use" || b.type === "web_search_tool_result"
  );

  return { text, citations, usedSearch, stopReason: message.stop_reason };
}

export function clientConfigured() {
  return Boolean(client);
}

export const AGENT_MODEL = MODEL;
