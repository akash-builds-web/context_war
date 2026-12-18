# PROOFIX AI — Context War

An evidence-first campus placement eligibility agent for the Klymb AI hackathon Problem 1. The application reviews exactly 30 short records, resolves policy and record conflicts, determines eligibility, and returns one to five distinct evidence IDs.

## Features

- Premium responsive dashboard with Dashboard, Records Management, Context Engine, Evidence Finder, Decision Centre, and API & Testing sections.
- Case ID + natural-language question + 30-record JSON packet input.
- Import, export, search, filter and edit document records.
- Final-policy-over-draft handling and explicit correction links (`replaces`, `supersedes`, `corrects`).
- Source authority ranking and equal-authority conflict detection.
- Deterministic rule evaluation for CGPA, active backlogs, attendance, branch, graduating batch, registration and disciplinary clearance when supplied as structured facts or supported text.
- `POST /api/context-war` returns only `{ "decision": "...", "evidence": [...] }`.
- `POST /api/analyze-preview` exposes criteria diagnostics for development.
- `GET /health` and `GET /api/health` health checks.
- `GET /docs` interactive API reference page.
- Automated test suite covering baseline, changed facts, missing proof, correction precedence, equal-authority conflict and invalid packets.

## Run locally

Requires Node.js 18 or later.

```bash
npm install
npm test
npm start
```

Open `http://localhost:3000`.

## API contract

`POST /api/context-war`

```json
{
  "case_id": "NEXA-DEMO-001",
  "question": "Does Asha qualify for the Nexa placement drive?",
  "documents": [
    {
      "id": "D1",
      "type": "final_policy",
      "authority": "official placement office",
      "status": "final",
      "facts": { "min_cgpa": 7.0, "max_active_backlogs": 0 },
      "text": "Nexa final policy requires CGPA at least 7.0 and zero active backlogs."
    }
  ]
}
```

The example shows one document only. A valid request must contain exactly 30 documents, each with a unique, non-empty `id`.

Successful response:

```json
{
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"]
}
```

`decision` is `eligible`, `ineligible`, or `insufficient_info`. Evidence must contain one to five distinct IDs from the submitted packet. The preview endpoint returns additional `meta` diagnostics; the required endpoint does not.

## Supported structured facts

Policy fields: `min_cgpa`, `max_active_backlogs`, `min_attendance`, `allowed_branches`, `allowed_batches`, `registration_required`, `disciplinary_clear_required`.

Student fields: `cgpa`, `active_backlogs`, `attendance`, `branch`, `graduation_year`, `registration`, `disciplinary_clear`.

Use structured `facts` for the most reliable extraction. Natural-language extraction is a convenience for common phrases, not a replacement for clean input data.

## Deploy on Render

1. Create a **public** GitHub repository and upload these files.
2. In Render, choose **New → Blueprint** and connect the repository.
3. Render reads `render.yaml`; create the web service.
4. Verify `https://YOUR-SERVICE.onrender.com/health` returns `{"status":"ok", ...}`.
5. Open the service root URL and submit a complete packet.

## Important scope and disclosure

- The engine is deterministic and rule-based; it is not a trained LLM and does not call an external AI model.
- The preloaded Nexa/Asha packet is fictional demonstration data, not an organizer-provided case packet.
- The initial scaffold, interface, rule engine, tests and documentation were AI-assisted in this development workflow. Review and understand the implementation before submission.
- The organizer's hidden test packets were not available during development. Run the tests and validate against the actual challenge data before claiming hidden-test coverage.
- The engine deliberately prefers insufficient information over guessing when evidence is missing or equally authoritative records conflict.

## Reproducible commit

```bash
git add .
git commit -m "Build PROOFIX AI Context War eligibility agent"
git rev-parse HEAD
```

Submit the full SHA produced by the last command. Do not invent a commit SHA before creating the commit.
