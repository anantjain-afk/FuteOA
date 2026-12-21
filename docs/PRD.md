# Project Change Desk — Product Requirements

Design uploads revised property briefs, AI identifies evidence-backed changes, a reviewer approves or rejects them, and Marketing and Sales see approved impacts. Alpha and Beta share one application with isolated data. The build budget is three hours. Requirements follow the FUTÉ Developer Practical Test, pp. 1–4.

## P0 — Mandatory acceptance criteria

Every item passes only if its full condition is demonstrated. Otherwise it fails.

| ID | Requirement | Sample input | Pass condition |
|---|---|---|---|
| P0-01 | Identity and isolation | Alpha Designer, Alpha Reviewer, Alpha Marketing, Beta Reviewer | All four seeded accounts log in. Alpha has Cedar Heights and Beta has Maple Court. Every server-side project, version, change and alert query enforces organisation membership. |
| P0-02 | Role permissions | Beta requests Alpha project URL/API. Designer attempts approval. | Both requests are denied server-side. Designers upload, reviewers decide, Marketing views approved changes and relevant alerts. |
| P0-03 | Versioned uploads | Exact Alpha V1, Alpha V2 and Beta V1 from brief p. 3, saved as separate TXT files | Designer uploads both Alpha versions. Beta V1 is seeded. Stored versions retain original content, project, version number, uploader and timestamp. Previous versions remain visible. |
| P0-04 | OpenAI comparison | Cedar Heights V1 → V2 | Live OpenAI response yields structured changes with old/new values, evidence from both versions, affected department and suggested action. Correct changes are limestone → terracotta, 1,200 → 1,350 sqm, 15 → 22 March 2027. Inferred/uncertain impacts are labelled. Unchanged apartment mix is omitted. |
| P0-05 | Review and publication | Pending facade change and reviewer comment | Usable pending-review screen supports approval or rejection with a comment. Decisions persist in history. Only approved changes become current and appear in the approved feed. |
| P0-06 | Department alerts | Approved change affecting Marketing or Sales | In-app alerts are created for affected departments upon approval. Department users view relevant approved impacts. Pending/rejected changes create no alerts. |
| P0-07 | Validation and recovery | Empty/invalid upload, missing comparison version, AI timeout | Clear error without crashing. Timeout preserves pending work and permits retry. Successful retry resumes comparison. |
| P0-08 | Reuse and architecture | Configure Beta's name/branding | Both organisations operate through one codebase and configuration. React/Next.js (or explained equivalent), Python/Node.js backend and persistent relational DB (PostgreSQL preferred, or local SQLite with migration explanation). Credentials use environment variables. |
| P0-09 | Automated tests | Cross-organisation request and workflow or AI parsing fixture | At least one automated access-control test and one workflow or AI-parsing test pass. |
| P0-10 | Cloud and secret handling | Restricted HR/agreed OpenAI test key and cloud host | Working restricted/temporary cloud URL with live AI and persistent storage. No live credentials in Git or browser code. Share demo account details securely. |
| P0-11 | Submission and ownership | Fresh checkout and 30-minute live review | Git link with commit history, README setup/env names/architecture sketch, schema or migration, test commands, limitations, AI and third-party usage, approximate API costs, deployment notes, actual hours and incomplete features. Screenshots or recording provide backup. Submit within agreed 48-hour window. Candidate drives demo and explains, modifies and tests the code live. |

## P1 — Optional improvements

- Text-based PDF support alongside TXT.
- Search/filter approved changes, refined responsive styling and optional video walkthrough.

## Failure case

If OpenAI times out after Alpha V2 upload, both originals survive, comparison remains pending with a visible error and retry action, and no current change or alert is published. Retrying can produce a reviewable summary.

## Assumptions and scope

- TXT meets the file-format requirement. Only synthetic brief data is used. Department alerts support Marketing and Sales. The required Marketing account demonstrates visibility.
- Each proposed change is independently reviewable. Evidence is shown for human verification before approval.
- Restricted AI key and cloud account availability are unconfirmed. If blocked, demonstrate local execution and document the blocker. Live AI/cloud remain unverified until demonstrated.
- The scope excludes production BIM/CAD comparison, external email/WhatsApp integrations and elaborate interface design.

## Proposed demo (30 minutes)

1. **Complete the workflow (15 min).** Explain architecture/schema (5 min), upload both Cedar Heights versions as Alpha Designer, compare with AI, approve a pending change as Reviewer and show Marketing's alert (10 min).
2. **Verify isolation (5 min).** Attempt direct Beta access to Alpha's project and a Designer approval request. Confirm both are denied.
3. **Show ownership (10 min).** Implement and test an interviewer-selected small change, then explain deployment, retry, API cost controls and onboarding 100 organisations.
