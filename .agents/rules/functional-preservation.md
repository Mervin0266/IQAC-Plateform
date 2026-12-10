---
trigger: always_on
description: Mandatory functional preservation rules for the IQAC Platform.
---

# IQAC Functional Preservation

These rules apply to all development activities.

1. The existing IQAC application is operational.
2. Preserve all existing backend functionality.
3. Do not modify backend source code.
4. Do not modify API contracts.
5. Do not modify database schemas or migrations.
6. Do not modify Supabase database operations.
7. Do not modify authentication or session management.
8. Do not modify role-based authorization.
9. Do not modify business logic or calculations.
10. Do not change existing import/export workflows.
11. Do not change report-generation logic.
12. Do not change external API integrations.
13. Do not change environment variables or deployment configuration.
14. Preserve existing routes and user permissions.
15. Never replace real application data with dummy data.
16. Prefer frontend-only changes.
17. Inspect existing event handlers and service connections before modifying components.
18. Inspect the complete diff after every implementation phase.
19. Stop and report if a protected modification appears necessary.
20. Never discard existing user changes.