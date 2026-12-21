# Project Change Desk build checklist

Each checkbox refers to acceptance criteria in the [PRD](PRD.md). The [architecture](ARCHITECTURE.md) traces the approval request.

- [x] **P0-01, P0-02, P0-08** — Create the schema, configure Alpha and Beta, seed the four accounts and enforce session, role and organisation checks on the server.
- [x] **P0-03** — Save the three exact TXT fixtures, seed Beta V1 and demonstrate both Alpha uploads with originals and version metadata intact.
- [x] **P0-04, P0-07** — Live Gemini comparison, evidence checks, invalid TXT handling and retry are verified locally. The PDF specifies OpenAI. The assessor accepted Gemini when the candidate asked.
- [x] **P0-05, P0-06** — Approve one proposal and reject another with comments. Verify decision history, the approved feed and department alerts.
- [x] **P0-09** — Automate a cross-organisation denial and a workflow or AI-parsing check. Run both and record their commands.
- [x] **P0-10** — Deploy with persistent storage and a restricted server-side key. Exercise live AI and the approval flow at the cloud URL. Share accounts securely.
- [ ] **P0-11** — Repository, README, schema, tests and screenshots are ready. Actual hours are recorded. Account sharing and rehearsal remain. Prepare the repository, README, schema, test commands and backup demo evidence. Document deployment, assistance, third-party code, costs, hours and gaps. Rehearse the 30-minute review and submit within the agreed window.

## Functional gaps closed

All six steps are complete, one commit each. Twenty-two automated tests pass, both in-process and on a PostgreSQL 18 server. A browser run with live Gemini covered a failed comparison, retry, approval, rejection and the Marketing alert. See [screenshots](screenshots/).

| Step | Gap | Approach | Done when |
|---|---|---|---|
| 1 | Next.js 16.2.10 has published critical advisories | Upgrade within major version 16 | Build and tests pass and `npm audit` is clean |
| 2 | Organisations have only a project name and accounts are hardcoded | One validated `config/organisations.json` holding name, project, accent colour, comment rule, AI limit and accounts | A third organisation works in a test through configuration alone |
| 3 | No view of current values, and an old proposal can be approved after a newer one | Derive the current value per field from approvals and refuse superseded approvals inside the decision transaction | Approving V2 after V3 returns 409 and creates no alert |
| 4 | Every impact has the same label | Return Inferred or Uncertain per change, with a server rule that marks tentative wording Uncertain | A "TBC" value is labelled Uncertain even if the model says otherwise |
| 5 | Logins, AI calls and request bodies are unlimited | Lock an account after repeated failures, cap AI calls per organisation, stop reading oversized bodies, record token use | Each limit has a passing test |
| 6 | Pending and decided changes share one list, and retry needs the pair reselected | Separate pending-review section and history, Approve and Reject buttons, one-click retry | Checked in a browser as each role |

## Verified live run (21 December 2026)

Run at https://fute-project-change-desk.onrender.com with Render, Neon and live Gemini.

| Check | Observed |
|---|---|
| Alpha V1 → V2 comparison | Three correct changes in 5.9 seconds, served by `gemini-3.5-flash-lite` |
| Beta Reviewer reads or approves an Alpha change by API | 404 for both |
| Designer or Marketing approves by API | 403 for both |
| Approval, then server restart | Marketing still sees the alert and **terracotta** as current |
| Session cookie | Secure, HttpOnly, SameSite Strict |
| Public JavaScript | No Gemini key or database address |

## Verified local run (before the steps above)

- Built with `npm run build` and served with `npm start` at http://127.0.0.1:3100. Passwords for the local accounts are generated in the ignored, owner-only `.local/accounts.env`.
- Alpha Designer used the browser file picker to upload `samples/alpha-v1.txt` and `samples/alpha-v2.txt`. After an initial provider failure, a retry on the saved versions using `gemini-2.5-flash` returned HTTP 200 with `{"source":"Gemini","count":3}`.
- The live proposals were limestone → terracotta, 1,200 sqm → 1,350 sqm and 15 March 2027 → 22 March 2027. The unchanged apartment mix was omitted.
- Alpha Reviewer approved the facade change with “Confirmed terracotta in Cedar Heights V2.” The response was `{"changeId":1,"status":"approved","alertedDepartments":["Marketing"]}`. Alpha Marketing saw **Entrance facade · Update brochure imagery and materials list to reflect terracotta facade.**
- `npm test` passed three tests. They cover direct cross-organisation denial, wrong-role denial, uploads, invalid input, approval/rejection, duplicate decisions, the rendered feed, and a simulated provider timeout followed by retry. Offline comparison output is labelled **Test fixture**. The browser run above used live Gemini.
- Both configured API keys were absent from the public build assets. Groq was unused. Cloud deployment remains open.

## Baseline before implementation

Checks ran in the project directory before these two planning files were added.

| Check | Observed result |
|---|---|
| File inventory (`rg --files --hidden -g '!.git'`) | Brief, preparation documents, PRD and Finder metadata only. No app source, README, dependency manifest, build/lint command or test suite. |
| `node --test` (Node v26.5.0) | Exit 0, zero tests discovered, zero failures. Application behaviour is unverified. |
| PRD ID check (Python) | Found exactly 11 unique, sequential table IDs from P0-01 through P0-11. |
| `git diff --check -- .` and scoped Git status | Exit 0. The parent repository reports the project files as untracked, so the diff check examined no tracked edits here. |

No pre-existing failing test was observed. Build, lint and application startup had no project entry points to run. Live AI, cloud deployment and all product acceptance checks remain unverified.
