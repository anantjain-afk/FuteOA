# Project Change Desk architecture

Next.js serves React screens and Node.js server routes. Data is stored in PostgreSQL, hosted on Neon for the live demo and run inside the app through PGlite for local use. The live comparison provider is Gemini, which the assessor accepted. The [approved PRD](PRD.md) retains the assessment's original OpenAI requirement. See the [README](../README.md) for setup and deployment.

## One request from input to result

Alpha Designer has uploaded both Cedar Heights briefs. Their comparison is complete, and the facade change is pending. An Alpha Reviewer sees “Entrance facade: limestone.” beside “Entrance facade: terracotta.” Marketing impact is labelled as inferred. The reviewer checks both excerpts, enters a comment and selects **Approve**.

| Step | Implementation file | Responsibility |
|---|---|---|
| 1 | `app/page.jsx` | Display the pending evidence and send the decision below using the signed-in reviewer's session. |
| 2 | `app/api/[...path]/route.js`, `lib/store.mjs` | Resolve the user, organisation and role from the session. Require Reviewer, validate the decision and comment, then call the database operation. |
| 3 | `decideChange` in `lib/store.mjs` | In one transaction that holds the organisation's lock, locate the change within the reviewer's organisation, require it to be pending, refuse an approval superseded by the same or a later version, append decision history and insert one alert per affected department on approval. Commit before returning success. Rejection records history and creates no alert. |
| 4 | `app/form.jsx`, `app/page.jsx` | Show the saved decision to the reviewer. On Marketing's next feed load, read approved changes for Alpha and alerts for Alpha Marketing. |

**Example request** from the Alpha Reviewer session, with illustrative IDs

```http
POST /api/changes/1/decision
Content-Type: application/x-www-form-urlencoded

decision=approve&comment=Confirmed+terracotta+in+Cedar+Heights+V2.
```

**Example response** after the transaction commits

```json
{"changeId":1,"status":"approved","alertedDepartments":["Marketing"]}
```

The reviewer sees “Approved.” Alpha Marketing sees the facade change and an action to update the project brochure. Other pending changes, including the clubhouse area, still need their own decisions.

## AI and application responsibilities

- **Gemini** compares the two selected texts and proposes structured changes. Each proposal carries old and new values, excerpts from both versions, the affected departments, a suggested action and an Inferred or Uncertain label. The server marks tentative wording such as TBC Uncertain. For example, the facade material is explicit in the brief. Updating the brochure is an inference.
- **Application code** scopes both version reads to the authenticated organisation and project. `lib/compare.mjs` calls Gemini server-side, validates the response fields and department, and checks each excerpt against its source version before saving proposals as pending. A reviewer judges whether the evidence supports the claimed change.
- **Missed changes** are found by `lib/missed.mjs` without AI. It compares labelled values in both briefs and warns the Designer and Reviewer about any difference the model left out, including added or removed fields.
- **Persistence** uses one configured project per organisation. Accounts, roles, branding and limits come from `config/organisations.json`, which `lib/config.mjs` validates at startup. [The schema](../db/schema.sql) stores sessions, immutable project versions and comparisons linked to both versions. Changes link to their comparison. Decisions record reviewer, comment and time. Alerts reference the approved change and recipient department. The `ai_calls` table records usage for limits and cost. Credentials come from server environment variables.

## How errors reach the user

Routes return an HTTP status and a safe JSON message. The screen displays the message beside the failed action and confirms success only after the server commits.

| Condition | Server and screen behaviour |
|---|---|
| Cross-organisation ID or wrong role | An organisation-scoped lookup returns 404 for an inaccessible change. A Designer's decision request returns 403. The screen shows “Change unavailable” or “Reviewer access required.” |
| Missing comment or competing decision | Return 422 and prompt for a comment, or 409 and refresh the saved decision. The pending-state check prevents duplicate history and alerts. |
| Superseded approval | Return 409 naming the newer value. The change can only be rejected. |
| Login or AI limit reached | Return 429. Versions and the pending comparison are kept. |
| Invalid upload or missing version | Return 422 with the field to correct. The Designer can replace the file or choose two versions. |
| AI timeout or invalid evidence | Keep both originals and the pending comparison. Return a retryable error. The Designer sees “Comparison incomplete” and a Retry action for the same version pair. A retry replaces no originals and creates no duplicate proposals. |
| Database write fails | Roll back the decision and alert together. Show “Request incomplete. Refresh and retry.” and reload the current state before retrying. |
