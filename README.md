# Project Change Desk

Design uploads a revised property brief, AI proposes the changes, a reviewer approves or rejects each one, and Marketing and Sales see the approved impact. Two fictional organisations, Alpha and Beta, share one codebase with separate data.

**Live demo:** https://fute-project-change-desk.onrender.com (free hosting, so the first visit after 15 idle minutes takes about a minute). Account passwords are shared separately.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React] -->|session cookie| N[Next.js on Node<br/>page and API routes]
  C[config/organisations.json<br/>names, colours, limits, accounts] --> N
  N -->|session, role and organisation checks| S[lib/store.mjs]
  N --> A[lib/compare.mjs<br/>checks AI evidence]
  A -->|server-side key| G[Gemini API]
  A --> S
  S --> P[(PostgreSQL<br/>db/schema.sql)]
```

Every query filters by the organisation in the signed-in user's session. A change is saved only if its quoted evidence appears word for word in both briefs, and nothing is published until a reviewer approves it. A separate check without AI warns staff about labelled values that differ but were not reported. [ARCHITECTURE.md](docs/ARCHITECTURE.md) follows one approval through the code.

| Table | Holds |
|---|---|
| `versions` | Original brief text, version number, uploader, time |
| `comparisons`, `changes` | A version pair and its proposed changes |
| `decisions`, `alerts` | Decision with comment, reviewer and time, and the department alert |
| `sessions`, `failed_logins`, `ai_calls` | Sign-in state, lockouts, AI usage |

## Run it

You need Node 22 or later. No database or API key is needed for the offline demo.

```sh
npm ci
npm run build
npm test
npm run demo
```

Open http://127.0.0.1:3100. Passwords are generated in `.local/accounts.env`, which Git ignores.

1. Sign in as `alpha-designer`. Save `samples/alpha-v1.txt`, then `samples/alpha-v2.txt`, and select **Compare versions**.
2. Sign in as `alpha-reviewer`. Approve **Entrance facade** with a comment and reject another change.
3. Sign in as `alpha-marketing`. The alert and the approved change **limestone → terracotta** appear.

`npm run demo` uses fixed results labelled **Test fixture**. `npm start` uses Gemini. Both keep data in `.local` unless `npm start` finds `DATABASE_URL`.

### Environment variables

Set these on the server or in an ignored `.env` file.

| Name | Purpose |
|---|---|
| `GEMINI_API_KEY` | Required for live comparison |
| `GEMINI_MODEL` | Optional, default `gemini-3.5-flash-lite` |
| `DATABASE_URL` | PostgreSQL connection. Without it, PostgreSQL runs inside the app through PGlite |
| `ALPHA_DESIGNER_PASSWORD` and one per account | Account passwords. The launcher generates any that are missing |
| `HOST`, `PORT` | Default `127.0.0.1` and `3100` |
| `DESK_CONFIG`, `DESK_DIR` | Other organisation file or local data folder |

## Tests

`npm test` needs a build first and makes no external calls. It covers cross-organisation and wrong-role denial, the full workflow, AI timeout and retry, invented and missed changes, alerts to several departments, superseded and simultaneous approvals, limits and onboarding a third organisation. To run the same tests on a PostgreSQL server:

```sh
TEST_DATABASE_URL=postgresql://user@localhost:5432/postgres npm test
```

Each test uses a temporary schema and removes it.

## Add an organisation

Add an entry to `config/organisations.json` with its name, project, accent colour, minimum comment length, daily AI limit and accounts, then restart. Locally the launcher creates the passwords. On a host, set one password variable per account. Invalid settings stop the server from starting.

## Deployment

The app runs on a free Render web service with a free Neon PostgreSQL database, both in Singapore. [render.yaml](render.yaml) lists the settings. Secrets are entered in Render. The schema is applied at startup, and pushes to `main` redeploy.

`GET /ping` confirms the app is awake without touching the database, so use it for scheduled checks. `GET /health` also checks the database and returns 503 if it is unreachable.

`npm run reset -- alpha --yes` permanently clears Alpha's saved work in the database named by `DATABASE_URL`, so the demo can start again.

## AI use and cost

Gemini compares the two briefs and returns structured changes. The assessment names OpenAI. The assessor accepted Gemini when the candidate asked.

One Cedar Heights comparison uses about 262 input and 365 output tokens. The demo uses Gemini's free tier. At the paid price in December 2026 ($0.30 per million input and $2.50 per million output tokens), that is about $0.001, or roughly $1 per 1,000 comparisons. Longer briefs cost more. Each organisation has a rolling 24-hour call limit, and `ai_calls` records tokens, duration and outcome for every call.

**AI assistance:** the application, tests and documents were written with OpenAI Codex and Claude Code, directed by the candidate. **Third-party code:** Next.js, React, node-postgres (`pg`) and PGlite.

## Time spent and incomplete features

Actual time spent: about 1.5 to 2 hours, with AI assistance.

Every core workflow requirement in the brief is built. Not included: PDF upload (the brief accepts TXT or PDF), approving fields that were added or removed between versions, and user administration.

## Known limitations

- Uploads are UTF-8 TXT files up to 64 KiB. PDFs are not supported.
- Each organisation has one project.
- The AI decides which departments a change affects, and its choice can vary between runs. The reviewer sees it before approving but cannot edit it.
- The missed-change warning reads `Label: value.` text. Differences in free-form text can still go unnoticed. Added and removed fields appear only as warnings and cannot be approved.
- Fields are matched by name, ignoring capitalisation. A field the model renames counts as a separate field.
- Accounts live in configuration. There is no password reset, single sign-on or user administration.
- Ten failed logins lock an account for five minutes, so someone who knows an account name can lock it.
- Free hosting sleeps when idle and has no uptime guarantee. On Gemini's free tier, Google may use submitted content, so only synthetic briefs belong here.
