---
trigger: always_on
description: Mandatory IQAC application preservation constraints.
---

# IQAC Functional Preservation

- Preserve all existing backend functionality.
- Do not modify API contracts.
- Do not change database schemas or migrations.
- Do not alter authentication or authorization.
- Do not alter business logic or calculations.
- Do not modify existing import/export workflows.
- Do not modify report-generation logic.
- Preserve existing routes and permissions.
- Prioritize frontend-only changes.
- Never replace real data with mock data.
- Inspect diffs after every implementation phase.
- Stop and report if a protected change is required.