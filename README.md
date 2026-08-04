# Operating Company — Agent System

A working system of 16 agents that build an intelligence-training academy, organised in three layers:

- **Executive:** COO, HR & Legal-Contracts, Finance
- **Content pillars (autonomous):** Intelligence, Undercover Operations, Human Asset Management, Command & Control — each with a Researcher and a Content Writer, reviewed by Quality Assurance
- **Enabling:** Quality Assurance, Compliance & Legal Oversight, Technology Procurement, Benin Local Logistics, General Counsel

**Content agents** run end to end on their own: they search the web, cite real sources, and produce a course module that QA reviews. **Action agents** (Finance, HR, Logistics, Procurement, General Counsel) prepare a recommendation and then STOP at a human-approval gate — they never execute a payment, contract, or purchase. Every agent runs under a strict no-inventions rule: any claim it cannot source is flagged `[UNVERIFIED]`.

---

## What you need before deploying

1. An Anthropic API key from console.anthropic.com (starts with `sk-`).
2. **Web search turned ON in the Console.** In console.anthropic.com, find the settings area and enable the web search tool for your organisation. Without this, the agents still run but cannot search — so this one toggle matters.
3. A Railway account (railway.app).

---

## Deploy on Railway — the short version

1. Put this folder in a GitHub repository (see the setup guide for the click-by-click).
2. In Railway: **New Project → Deploy from GitHub repo →** choose this repo.
3. In your service's **Variables**, add one variable:
   - `ANTHROPIC_API_KEY` = your key from step 1
4. Still in Railway, add two blocks to the project by clicking **New**:
   - **Postgres** (Railway sets `DATABASE_URL` automatically — you don't type it)
   - **Redis** (reserved for future background jobs; safe to add now)
5. Railway builds and starts it. Open the URL it gives you (ends in `.up.railway.app`).
6. The top of the page shows a status bar. Confirm **API key: configured ✓**. Then run a content pillar to test.

If the status bar says the key is not set, add it in Variables and redeploy.

---

## Running locally (optional, for a technical helper)

```bash
npm install
ANTHROPIC_API_KEY=sk-... npm start
# open http://localhost:3000
```

With no `DATABASE_URL`, it uses a local SQLite file (`academy.db`) so it runs anywhere.

---

## How it works (for a technical helper)

- `src/agents/definitions.js` — all 16 agents, their charters, the no-inventions clause, and the approval gate. This is the heart of the system.
- `src/agents/client.js` — wraps the Anthropic Messages API with the built-in `web_search_20250305` tool and extracts text + citations.
- `src/orchestrator.js` — runs a pillar end to end (Researcher → Writer → QA), handing each output to the next, and runs single agents. Persists every step.
- `src/store.js` — Postgres in production (`DATABASE_URL`), SQLite locally.
- `src/server.js` — Express API + serves the UI. Pillar runs stream progress via Server-Sent Events.
- `public/index.html` — the control panel (no build step).
- `scripts/selfcheck.js` — validates structure/wiring without calling the API. Run with `node scripts/selfcheck.js`.

## Important honesty notes

- The system produces **sourced drafts**. It does not replace the practitioner-level experts (former analysts, case officers, commanders) the project needs to review content.
- Action agents deliberately stop before any irreversible act. This is a safety design, not a limitation to remove.
- Confirm current API and web-search pricing on Anthropic's official pricing page before running at volume.
