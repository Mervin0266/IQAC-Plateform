
# IQAC Platform — Project Engineering Instructions

## Project identity
This is the existing CHRIST (Deemed to be University) IQAC Platform.
It is an established production-oriented application, not a new project.

## Primary task
Redesign the frontend UI/UX while preserving all existing application
functionality, business logic, API integrations and data behaviour.

## Mandatory protection rules
- Do not change backend services, database schemas, migrations or SQL.
- Do not change API endpoints, request payloads or response contracts.
- Do not change authentication, session handling, authorization or RBAC.
- Do not remove, rename or disable existing routes, modules or features.
- Do not change existing calculations, metric definitions or report logic.
- Do not replace real data with mock data or hardcoded values.
- Do not remove upload, bulk upload, single-entry or validation workflows.
- Do not change environment variables or deployment configuration.
- Do not introduce a new UI framework or state-management library without
  proving that the existing stack cannot support the requirement.
- Do not perform broad refactors unrelated to the requested UI redesign.

## Engineering process
1. Inspect the existing implementation before editing.
2. Identify the components, routes, hooks, styles and APIs involved.
3. Record existing behaviour and baseline test results.
4. Reuse existing components and logic where appropriate.
5. Separate visual changes from functional changes.
6. Implement in small, reviewable phases.
7. Run relevant tests after each phase.
8. Inspect the final diff for unintended changes.

## Design identity
- Primary: CHRIST Blue #2957A4
- Accent: CHRIST Gold #D2AE6D
- Text: CHRIST Charcoal #201E1E
- Light theme for the initial redesign.
- Use the existing institutional logo and brand assets.
- Prefer Inter if it is already available or can be added safely.
- Maintain readable contrast and consistent spacing.

## Existing behaviour
All existing routes, permissions, filters, dashboard tabs, module workflows,
tables, report generation, uploads, charts and navigation must continue working.

## Completion criteria
Do not report completion merely because the app compiles.
Verify the affected screens in the browser, run relevant tests, inspect
console errors and provide a summary of changed files and preserved behaviour.
