
---
name: iqac-ui-redesign
description: Redesign the existing IQAC Platform frontend using the agreed CHRIST institutional SaaS design system while preserving all existing routes, business logic, API contracts, filters, dashboards, uploads and report workflows.
---

# IQAC UI Redesign Skill

## Before implementation
1. Read the project AGENTS.md and all applicable rules.
2. Read references/iqac-design-spec.md.
3. Read references/feature-preservation.md.
4. Inspect the current application structure.
5. Identify existing routes and component ownership.
6. Map current components to proposed visual changes.
7. Record baseline behaviour and test results.

## Design principles
- CHRIST Blue #2957A4 is the primary colour.
- CHRIST Gold #D2AE6D is the institutional accent.
- CHRIST Charcoal #201E1E is the primary text colour.
- Light theme only for the initial redesign.
- Use consistent spacing, typography, buttons and surfaces.
- Keep layouts suited to each page's actual purpose.
- Avoid visual clutter and excessive decoration.

## Dashboard requirements
Preserve all eight dashboard tabs:
1. Executive Overview
2. Explore Analytics
3. Diversity & Inclusion
4. Comparison Studio
5. Analysis Builder
6. Metric & Formula Studio
7. My Dashboards
8. Data Governance

Preserve the approved hybrid global/local filter behaviour.
Preserve the IPR calendar-year filter independently.
Preserve all existing metric calculations and data sources.

## Implementation strategy
- Design tokens first.
- Application shell and sidebar second.
- Dashboard navigation and filters next.
- Dashboard tabs in controlled groups.
- Common tables, forms and uploads.
- Academic and research modules.
- Institutional Report Builder.
- Responsive and accessibility refinement.
- Final regression testing.

## Restrictions
Never invent metrics, data or integrations.
Never replace existing functionality with a static mockup.
Never delete a feature because it is difficult to redesign.
Never change backend or database functionality.

## Completion
Provide changed files, screenshots, tests, regressions checked,
remaining limitations and a summary of preserved functionality.


## Mandatory Reference Documents

Before analysing or implementing any IQAC Platform UI/UX changes,
you MUST read the following documents completely:

1. references/iqac-design-spec.md
2. references/feature-preservation.md

### iqac-design-spec.md

This is the authoritative approved design specification.

It defines:
- 21 approved design decisions.
- CHRIST brand identity.
- Application shell and sidebar.
- Eight dashboard tabs.
- Hybrid filtering behaviour.
- Analytics and chart presentation.
- Table and form design.
- Report Builder.
- Responsive and accessibility requirements.

### feature-preservation.md

This is the existing functionality preservation inventory.

It defines:
- Existing modules and navigation.
- Dashboard functionality.
- Routes and components to inspect.
- API and data behaviour to preserve.
- Upload and form workflows.
- Report generation and exports.
- Permissions and integrations.
- Existing business rules.

### Mandatory instruction

Never implement a design change by removing an existing feature.

Before modifying a component, compare its existing functionality
with feature-preservation.md.

If the actual source code differs from the documentation,
inspect the source code and report the discrepancy.

Do not invent missing routes, APIs, integrations or functionality.
