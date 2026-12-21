# Project Change Desk build checklist

Each checkbox refers to acceptance criteria in the [PRD](PRD.md). The [architecture](ARCHITECTURE.md) traces the approval request.

- [x] **P0-01, P0-02, P0-08** — Create the schema, configure Alpha and Beta, seed the four accounts and enforce session, role and organisation checks on the server.
- [x] **P0-03** — Save the three exact TXT fixtures, seed Beta V1 and demonstrate both Alpha uploads with originals and version metadata intact.
- [ ] **P0-04, P0-07** — The PDF specifies OpenAI. The candidate selected Gemini. Live Gemini comparison, evidence checks, invalid TXT handling and retry are verified locally. Original provider criterion awaits assessor acceptance.
- [x] **P0-05, P0-06** — Approve one proposal and reject another with comments. Verify decision history, the approved feed and department alerts.
- [x] **P0-09** — Automate a cross-organisation denial and a workflow or AI-parsing check. Run both and record their commands.
- [ ] **P0-10** — Deploy with persistent storage and a restricted server-side key. Exercise live AI and the approval flow at the cloud URL. Share accounts securely.
- [ ] **P0-11** — Prepare the repository, README, schema, test commands and backup demo evidence. Document deployment, assistance, third-party code, costs, hours and gaps. Rehearse the 30-minute review and submit within the agreed window.

## Verified local run

- Built with `npm run build` and served with `npm start` at http://127.0.0.1:3100. Passwords for the local accounts are generated in the ignored, owner-only `.local/accounts.env`.
- Alpha Designer used the browser file picker to upload `samples/alpha-v1.txt` and `samples/alpha-v2.txt`. After an initial provider failure, a retry on the saved versions using `gemini-2.5-flash` returned HTTP 200 with `{"source":"Gemini","count":3}`.
- The live proposals were limestone → terracotta, 1,200 sqm → 1,350 sqm and 15 March 2027 → 22 March 2027. The unchanged apartment mix was omitted.
- Alpha Reviewer approved the facade change with “Confirmed terracotta in Cedar Heights V2.” The response was `{"changeId":1,"status":"approved","alertedDepartments":["Marketing"]}`. Alpha Marketing saw **Entrance facade · Update brochure imagery and materials list to reflect terracotta facade.**
- `npm test` passed three tests. They cover direct cross-organisation denial, wrong-role denial, uploads, invalid input, approval/rejection, duplicate decisions, the rendered feed, and a simulated provider timeout followed by retry. Offline comparison output is labelled **Test fixture**. The browser run above used live Gemini.
- Both configured API keys were absent from the public build assets. Groq was unused. Cloud deployment, measured live cost and the assessment's exact OpenAI requirement remain open.

## Baseline before implementation

Checks ran in the project directory before these two planning files were added.

| Check | Observed result |
|---|---|
| File inventory (`rg --files --hidden -g '!.git'`) | Brief, preparation documents, PRD and Finder metadata only. No app source, README, dependency manifest, build/lint command or test suite. |
| `node --test` (Node v26.5.0) | Exit 0, zero tests discovered, zero failures. Application behaviour is unverified. |
| PRD ID check (Python) | Found exactly 11 unique, sequential table IDs from P0-01 through P0-11. |
| `git diff --check -- .` and scoped Git status | Exit 0. The parent repository reports the project files as untracked, so the diff check examined no tracked edits here. |

No pre-existing failing test was observed. Build, lint and application startup had no project entry points to run. Live AI, cloud deployment and all product acceptance checks remain unverified.
