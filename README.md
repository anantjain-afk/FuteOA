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
2. Sign out and sign in as `alpha-reviewer`. Approve **Entrance facade** with the comment “Confirmed terracotta in Cedar Heights V2.” Reject another proposal to see the difference in the feed.
3. Sign in as `alpha-marketing`. The approved feed shows **limestone → terracotta**. The Marketing alert suggests updating the project brochure.

## Live provider

Run `npm start` for Gemini mode. Supply `GEMINI_API_KEY` through the server environment or an ignored `.env` file. Set `GEMINI_MODEL` to a structured-output model available to your key (default `gemini-2.5-flash`). Restart after changing credentials. Fixture and live runs use separate SQLite files. Upload the sample pair in each mode. A missing key or failed request leaves the comparison pending for retry.

Gemini is the candidate-requested provider change. The assessment specifies OpenAI. Confirm assessor acceptance before claiming that requirement. The live local run used Gemini 2.5 Flash and produced three validated proposals. The fixture makes zero API calls. The live cost was not measured. Cloud deployment remains unverified.

## Storage and checks

`lib/store.mjs` defines the schema. Project IDs double as organisation partitions in this two-project slice. Sessions expire after eight hours. Approval, history and alert insertion share one transaction. To migrate to PostgreSQL, introduce organisation and project tables before hosting multiple projects per organisation, port the SQLite queries and migration, then repeat the isolation and workflow tests against PostgreSQL.

The server binds to loopback. `PORT` overrides 3100 and `DESK_DIR` selects a separate local data directory. Keep it private and outside version control. Tests launch isolated local servers and use temporary databases. They exercise the fixture workflow and a separately labelled simulated Gemini timeout. No external API calls are made during tests.
