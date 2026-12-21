# Project Change Desk

Run from this directory with Node 22.13+ and npm. The local build uses Next.js, Node and SQLite.

```sh
npm ci
npm run build
npm test
npm run demo
```

Open http://127.0.0.1:3100. The launcher generates a unique password for each demo account in the owner-only file `.local/accounts.env`. Open it locally to sign in. Passwords and session cookies are excluded from application logs.

1. Sign in as `alpha-designer`. Save `samples/alpha-v1.txt` and then `samples/alpha-v2.txt`. Compare V1 to V2. Fixture mode labels all three proposals **Test fixture**.
2. Sign out and sign in as `alpha-reviewer`. Under **Pending review**, enter the comment “Confirmed terracotta in Cedar Heights V2.” and select **Approve** for the entrance facade. Reject another proposal to see the difference in the feed.
3. Sign in as `alpha-marketing`. The approved feed shows **limestone → terracotta**. The Marketing alert suggests updating the project brochure.

## Live provider

Run `npm start` for Gemini mode. Supply `GEMINI_API_KEY` through the server environment or an ignored `.env` file. Set `GEMINI_MODEL` to a structured-output model available to your key (default `gemini-2.5-flash`). Restart after changing credentials. Fixture and live runs use separate SQLite files. Upload the sample pair in each mode. A missing key or failed request leaves the comparison pending for retry.

The assessment specifies OpenAI. The assessor accepted Gemini when the candidate asked. A live local run with Gemini 2.5 Flash produced three validated proposals in 4.7 seconds, using 206 input tokens and 326 output tokens including thinking. The fixture makes zero API calls. Cloud deployment remains unverified.

## Organisations and limits

`config/organisations.json` holds every client's name, project, accent colour, minimum comment length, AI limit and accounts. To onboard a client, add an entry and restart. The launcher adds a password for each new account to `.local/accounts.env`. Invalid settings stop the server at startup. `DESK_CONFIG` selects another file. `test/onboarding.test.mjs` onboards a third organisation this way.

- **AI calls:** `dailyComparisonLimit` caps calls per organisation over a rolling 24 hours, including failed calls. The `ai_calls` table records outcome, duration and tokens. The same details are logged without document content.
- **Logins:** ten failed attempts lock an account for five minutes. Someone who knows an account name can trigger this lock.
- **Uploads:** UTF-8 TXT files up to 64 KiB.

## Current values

The approved change from the latest version sets each field's current value. Once a value is approved, a proposal for the same field from the same or an older version can only be rejected. Fields are matched by name, ignoring capitalisation, so a field the model renames counts as a separate field.

## Storage and checks

`lib/store.mjs` defines the schema. Project IDs double as organisation partitions in this two-project slice. Sessions expire after eight hours. Approval, history and alert insertion share one transaction. To migrate to PostgreSQL, introduce organisation and project tables before hosting multiple projects per organisation, port the SQLite queries and migration, then repeat the isolation and workflow tests against PostgreSQL.

The server binds to loopback. `PORT` overrides 3100 and `DESK_DIR` selects a separate local data directory. Keep it private and outside version control. Tests launch isolated local servers and use temporary databases. They exercise the fixture workflow and a separately labelled simulated Gemini timeout. No external API calls are made during tests.
