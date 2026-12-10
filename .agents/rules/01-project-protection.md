
---
trigger: always_on
---

# Project Protection

This task is strictly a frontend presentation redesign.

Before editing any file:
- Determine whether it contains business logic or presentation logic.
- Preserve existing data flow, API calls, hooks and event handlers.
- Do not modify backend or database files.
- Do not rewrite authentication or authorization.
- Do not remove existing functionality to simplify a layout.

If a visual requirement appears to require a business-logic change,
stop and explain the dependency before proceeding.
