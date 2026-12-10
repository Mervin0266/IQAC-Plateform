# IQAC Platform — Agreed UI/UX Design Specification

**Document purpose:** This is the approved design reference for the frontend UI/UX redesign of the existing CHRIST (Deemed to be University) IQAC Platform.

**Status:** Design decisions confirmed by the user. This document governs presentation and interaction design only. It does not authorise changes to backend services, database schemas, API contracts, business rules, calculations, authentication, permissions, routes or existing workflows.

**Project identity:** CHRIST (Deemed to be University), Bangalore Kengeri Campus — IQAC Platform.

---

## 1. Core design goal

Redesign the existing application as a modern, professional, light-first institutional SaaS platform. The design should feel coherent across the application while recognising that analytics, data-management, uploads, forms, configuration tools and reporting workspaces have different purposes and should not all be forced into the same page template.

The redesign must improve:

- Information hierarchy and readability.
- Navigation clarity and consistency.
- Dashboard and analytics comprehension.
- Filter discoverability and predictable behaviour.
- Table, form and upload usability.
- Report configuration and preview experience.
- Responsiveness across desktop, laptop, tablet and mobile.
- Accessibility and interaction feedback.

The redesign must preserve all existing features and workflows listed in `feature-preservation.md`.

## 2. Official visual identity

Use the supplied CHRIST institutional palette as the primary brand reference:

| Token | Hex | Intended use |
|---|---|---|
| CHRIST Blue | `#2957A4` | Primary actions, selected navigation, links, key data series and focus accents |
| CHRIST Gold | `#D2AE6D` | Institutional accent, secondary emphasis and restrained highlights |
| CHRIST Charcoal | `#201E1E` | Primary text and strong contrast |

Additional design guidance:

- Use a light theme for the initial redesign. Do not introduce a dark theme in this implementation.
- Prefer white cards and restrained neutral page backgrounds.
- Use subtle borders and restrained shadows; avoid excessive elevation.
- Use Inter as the preferred font if it is already available or can be introduced without disrupting the project.
- Keep gold as an accent. Do not use it for small text on white backgrounds unless contrast is sufficient.
- Use additional restrained semantic colours for chart series, categories, comparisons, statuses and alerts when needed. Do not limit every chart to only blue and gold.
- Use existing institutional logos and assets initially. Keep their integration replaceable later.
- Maintain visible focus, hover, active, disabled, loading and error states.

## 3. Approved global design decisions — 21 items

The following 21 recommendations were accepted by the user and are the approved baseline.

1. **Default dashboard tab:** Executive Overview.
2. **Small-screen tab navigation:** Adaptive horizontal navigation with a More/overflow menu on smaller screens. Avoid unpredictable tab wrapping.
3. **Dashboard filter persistence:** Retain dashboard filter selections when the user leaves and later returns during the current dashboard session. Do not automatically reset them.
4. **Default academic years:** Select the most recent/default four academic years initially and provide an option to select all available academic years.
5. **Filter application:** Hybrid behaviour. Simple filters auto-apply; complex multi-select filters can use an explicit Apply action.
6. **Irrelevant global filters:** Display filters relevant to the current dashboard domain prominently. Put other global filters in an expandable All Filters area rather than removing them.
7. **Local filter persistence:** Retain local filters independently for each dashboard tab when navigating away and returning.
8. **KPI hover/focus detail:** Show a compact floating detail card with metric name, value, previous-period comparison and one supporting detail. Use a light surface, subtle animation and minimal text. Essential details must also be accessible by keyboard focus and touch; do not make hover the only way to access information.
9. **Chart colours:** Use CHRIST Blue and Gold as the primary institutional colours, with additional restrained semantic colours for categories and comparisons.
10. **Chart interaction:** Use tooltips, clickable points, drill-down and cross-filtering where supported by existing data and application logic. Do not invent unsupported interactions.
11. **Table density:** Comfortable density by default, with an optional compact mode.
12. **Table row actions:** Keep the primary action visible. Place secondary actions in a three-dot overflow menu.
13. **Forms:** Short forms in dialogs; long forms on dedicated full pages. Preserve the existing field definitions, validations and submit behaviour.
14. **Upload UI:** Keep dedicated sections on the same page. Show the more frequently used operation first. Clearly separate bulk upload from single entry.
15. **Report Builder:** Use a dedicated full-page workspace.
16. **Report preview:** Use a full-width preview with a collapsible configuration panel.
17. **Formula Studio vs Analysis Builder:** Keep the designs distinct. Formula Studio is developer/editor-oriented; Analysis Builder is a visual configuration tool.
18. **Theme:** Light theme only for the initial redesign.
19. **Responsive priority:** Desktop-first, while supporting laptop, tablet and mobile.
20. **Sidebar:** Retain desktop resize behaviour (drag, keyboard resize and double-click reset where currently implemented); use adaptive collapsible navigation on smaller screens.
21. **Branding assets:** Use existing logos and brand assets initially, while keeping the design ready for later asset replacement.

## 4. Application shell and navigation

### 4.1 Application shell

Create a consistent application shell with a clear institutional identity, page title/header area, content container and persistent navigation. Reuse the existing application shell and routing architecture wherever practical.

Preserve the current user context, role and department information, permissions, module visibility, search, notifications, dashboard shortcut, administration shortcut and sign-out behaviour.

### 4.2 Sidebar

The existing sidebar is resizable on desktop. Preserve its current default width and supported resizing behaviour; inspect the actual implementation rather than hardcoding assumed dimensions. Preserve:

- Drag-to-resize.
- Keyboard resizing.
- Double-click reset.
- User context card.
- Global quick search.
- Permission-filtered and module-configuration-filtered navigation.
- Notification entry.
- Dashboard home entry.
- Admin shortcut.
- Sign-out.

On tablet/mobile, use an adaptive collapsible navigation pattern. Keep all currently available navigation items and permissions.

### 4.3 Dashboard navigation

Keep the eight dashboard tabs in this order:

1. Executive Overview
2. Explore Analytics
3. Diversity & Inclusion
4. Comparison Studio
5. Analysis Builder
6. Metric & Formula Studio
7. My Dashboards
8. Data Governance

Use horizontal navigation on wider screens and an overflow/More menu on narrower screens. Executive Overview is the default landing tab. Explore Analytics has its own secondary navigation for its seven domains.

## 5. Hybrid dashboard filter design

The dashboard uses a hybrid global/local filter model.

### 5.1 Global filters

Preserve these seven global filter dimensions:

1. Campus
2. School/Faculty
3. Department
4. Academic Years (multi-select)
5. Academic Level
6. Graduating Batch
7. Indexing Tier

Global filters persist across all eight dashboard tabs. They are scoped to the Dashboard workspace and must not automatically carry into separate management modules such as Publications, Student Details or Faculty Details.

### 5.2 Local filters

- Local filters belong to their own dashboard tab or analytics section.
- Local filters persist independently per tab when navigating away and returning.
- Local filters narrow the active global scope; they must not silently replace or override it.
- If a parent selection changes, clear dependent child selections that are no longer valid while retaining valid selections.
- Show an active-scope summary and clear/reset actions.
- Simple filters auto-apply. Complex multi-select filters may require Apply.
- Put less-relevant global filters in an expandable All Filters area, rather than removing them.
- Derive filter options from the full relevant available data scope/API data, not only the currently displayed page of a paginated table.

### 5.3 Special filter dimensions

- IPR calendar-year filtering is independent of Academic Year filtering where appropriate.
- Student analytics must retain Academic Level semantics.
- Research analytics must retain Indexing Tier semantics.
- Placement analytics must retain Graduating Batch semantics.
- Do not reinterpret or merge these dimensions for visual convenience.

## 6. Dashboard tab specifications

### 6.1 Tab 1 — Executive Overview

Preserve the six clickable KPI cards:

- Enrolled Students.
- Full-Time Faculty, including Student-Faculty Ratio (SFR).
- Publications, including Scopus/Web of Science scope where currently supported.
- Total Citations.
- Extramural Grants, with existing INR Crores/Lakhs presentation.
- Placement Rate, including Average CTC in LPA.

Preserve the existing KPI navigation to related management modules.

Preserve the dual comparative chart area:

- Annual multi-year institutional progression, including students, publications and placements, with existing dual-axis semantics.
- Department comparative distribution, including students and teaching faculty, with existing dual-axis semantics.

Preserve the university structural hierarchy:

- Campuses.
- Schools.
- Departments.
- Programs.
- Academic levels.

Preserve the six quality-management workspace cards and their live-stat footers:

- Student Details.
- Faculty Details.
- Research Publications.
- Extramural Research Grants.
- Campus Placements.
- Accreditation Master (NAAC/NBA).

Preserve accreditation and ranking reference benchmarks, including the existing NAAC SSR grade/CGPA, NIRF overall and discipline references, Strategic Plan 2025–30, and NAAC seven-criteria standing/targets. Clearly distinguish fixed/reference benchmark information from live filtered institutional metrics. Do not alter source values or imply that a reference benchmark is a live calculation.

### 6.2 Tab 2 — Explore Analytics

Preserve the seven analytics domains and their existing content.

#### A. Student Analytics

- Enrolled student KPI.
- UG, PG and doctoral counts.
- Enrolment by academic level chart.
- Gender ratio chart.
- Existing relevant filters and drill-downs.

#### B. Academic Performance

- Preserve the current notice that examination/CGPA metrics await the Controller of Examinations (CoE) API.
- Do not fabricate marks, grades, CGPA or performance data.

#### C. Teaching Faculty

- Total faculty KPI.
- PhD-qualified faculty KPI.
- Professor/Associate Professor KPI.
- Assistant Professor KPI.
- Cadre and gender charts.
- Departmental Academic & Faculty Ratios table, including Students, Faculty, SFR, PhD Holders and Average Experience.

#### D. Non-Teaching Staff

- Preserve the existing HR ERP integration-pending notice.
- Do not invent staff analytics while the integration is pending.

#### E. Research & Innovation

Research Analytics must retain:

- Publications.
- Approved citations.
- Extramural grants.
- Consultancy inflow.
- Total patents.
- Periodicals.
- Annual publications/citations trend with its existing dual-axis meaning.
- Journal indexing distribution.

IPR views must retain:

- Overview.
- Patents.
- Copyrights.
- Independent calendar-year filter.
- Multi-department comparison.
- Original versus current department attribution.
- Interactive record drill-down modal.

#### F. Placements & Internships

Preserve six KPIs:

- Unique Placed.
- Total Job Offers.
- Placement Rate.
- Average Package.
- Highest Package.
- Median Package.

Preserve compensation-range breakdown in LPA and leading corporate recruiter comparison.

#### G. Achievements & Outreach

Preserve clickable KPIs and live module stats for:

- Professional Development.
- Invited Talks.
- Awards & Honors.
- E-Contents Developed.
- Periodicals.

### 6.3 Tab 3 — Diversity & Inclusion

Preserve the existing population views:

- Enrolled students.
- Teaching faculty.
- Non-teaching staff (subject to existing HR integration status).

Preserve these metrics and visualisations:

- Female representation.
- Gender parity index.
- National reach (states/UTs).
- International students/faculty.
- Gender distribution chart.
- State domicile horizontal bars.

**Mandatory privacy rule:** demographic cells/counts smaller than five must display as `<5`. The redesign must not permit hidden values to be reconstructed from related totals, charts, filter combinations or exported presentation elements. Preserve the existing suppression policy and verify it after visual changes.

### 6.4 Tab 4 — Comparison Studio

Preserve department inclusion chips, Select All and Reset.

Preserve all five comparison modes:

1. **Single Metric Comparison:** Publications, Citations, Faculty, Students and Placed Students.
2. **Multi-Metric Matrix:** existing publications, faculty and citations comparison with its existing axis semantics.
3. **Normalized per Faculty/SFR:** Publications per Faculty, SFR and Grants per Faculty in INR Lakhs.
4. **Institutional Rankings:** citations, faculty, publications per faculty and placements.
5. **Target vs Actual:** NAAC seven criteria against the existing Cycle 4 target.

Present it as an advanced analytical comparison workspace. Preserve calculations, modes, department selections and data scope.

### 6.5 Tab 5 — Analysis Builder

Preserve the five-step widget designer:

1. Domain (existing seven domains).
2. Metric.
3. Group-by dimension (Department, Academic Year, Academic Level, as currently supported).
4. Visualization (Bar, Line, Area, Donut, Table, as currently supported).
5. Palette/theme and optional title.

Preserve live preview and Save Widget to My Dashboards dialog. Make the UI a visual configuration tool with preview prominent. Do not add unsupported dimensions or chart types.

### 6.6 Tab 6 — Metric & Formula Studio

Preserve inputs for:

- Metric name.
- Domain.
- Unit.
- Format: ratio, percentage, currency or raw number, as currently implemented.
- Arithmetic expression.

Preserve the token/operator palette and the existing nine system tokens:

- `total_publications`
- `total_citations`
- `total_faculty`
- `total_students`
- `placed_students`
- `eligible_students`
- `sponsored_grants_lakhs`
- `consultancy_inflow_lakhs`
- `patents_granted`

Preserve operators `+`, `-`, `*`, `/`, `(` and `)`.

Preserve expression syntax validation, division-by-zero risk validation, save operation, built-in verified formulas and user metrics.

The existing save API is `POST /api/institutional-analytics/custom-metrics`; preserve its contract exactly. Use a developer/editor-oriented interface, clearly distinct from Analysis Builder.

### 6.7 Tab 7 — My Dashboards

Preserve the existing board templates:

- Executive Workspace.
- NAAC Criterion 3 Research Kit.
- Placement & Career Readiness.

Preserve existing widget removal and Add Custom Widget behaviour (which navigates to Analysis Builder). Do not introduce drag-and-drop layout editing or user design customisation as part of this redesign.

### 6.8 Tab 8 — Data Governance

Preserve KPIs:

- Overall Verification Rate.
- Faculty Profile Completeness.
- Pending Department Review.
- Supporting Proofs Attached.

Preserve the module verification/proof compliance table for Publications, Patents, Consultancy, Sponsored Grants and Placements, including approval rates and Review deep links. Use a structured compliance-oriented design.

## 7. Common page and component patterns

Use consistent reusable components where they fit the real workflow. Do not force every module to use one layout.

### Data-management pages

For pages such as Publications, Faculty Details, Student Details and Patents, retain the existing management operations and use a suitable combination of:

- Summary metrics where they already exist or are appropriate to existing data.
- Search and filters.
- Sortable tables.
- Pagination.
- Bulk selection/actions where supported.
- Status badges.
- Row actions.
- Loading, empty and error states.

### Tables

Use a consistent table system while preserving module-specific columns and actions:

- Comfortable default density.
- Optional compact density.
- Sorting, search, filters and pagination where already supported.
- Bulk selection where currently available.
- Column visibility only where supported by the existing module or approved design.
- Sticky headers where useful and safe.
- Contained horizontal scrolling for wide tables.
- Primary row action visible.
- Secondary actions grouped in a three-dot menu.

Do not remove columns or actions to make a table visually simpler.

### Upload-focused pages

- Keep bulk upload and single entry clearly separated.
- Place the more frequently used operation first.
- Use dedicated sections on the same page where appropriate.
- Preserve templates, parsing, validation, preview, confirmation, progress and result handling.
- Preserve existing upload endpoints and processing logic.

### Forms

- Short forms may use dialogs.
- Long forms should use dedicated pages.
- Preserve all field definitions, required/optional rules, defaults, validation, conditional behaviour and submission logic.
- Avoid changing data-entry semantics for visual consistency.

### Analytics pages

Use layouts appropriate to the data: KPI groups, charts, comparisons and tables. Keep chart legends, units, axes, tooltips and filters clear. Support drill-down/cross-filter interactions only where the current data and logic support them.

### Report/configuration pages

Use clear step progress, configuration hierarchy and preview. Preserve existing state and validation behaviour.

## 8. Interaction and accessibility requirements

- Hover effects must not cause layout shifts.
- Hover detail cards must have keyboard-focus and touch alternatives.
- Provide visible focus indicators.
- Labels must be associated with form controls.
- Do not use colour as the only status signal.
- Use readable contrast and type sizes.
- Keep clickable targets usable on touch devices.
- Ensure popovers and menus are not clipped by containers.
- Keep dialogs within the viewport and allow scrolling for long content.
- Preserve loading/error feedback and prevent duplicate submissions where existing logic already handles them.

## 9. Responsive requirements

Prioritise desktop while supporting laptop, tablet and mobile. Use these verification widths:

- Desktop: 1440px.
- Laptop: 1280px.
- Tablet: 768px.
- Mobile: 390px.

Requirements:

- Full desktop sidebar with its existing resize functionality.
- Adaptive collapsible navigation on smaller screens.
- Dashboard tabs adapt to a More/overflow menu.
- Analytics grids collapse appropriately.
- Tables scroll within their own containers rather than causing page-wide overflow.
- Filters remain discoverable and usable.
- Dialogs, menus and popovers fit the viewport.
- Charts resize without losing meaningful labels or legends.
- Forms remain usable without clipped controls.
- Important information is not hidden on mobile.

## 10. Implementation and verification expectations

Before changing a shared component, inspect all of its consumers. Before changing a page, identify its route, hooks, data source, event handlers and permissions.

Implement in reviewable phases:

1. Design tokens and shared UI primitives.
2. Application shell and sidebar.
3. Dashboard navigation and hybrid filter presentation.
4. Executive Overview.
5. Explore Analytics.
6. Diversity & Inclusion and Comparison Studio.
7. Analysis Builder, Metric & Formula Studio, My Dashboards and Data Governance.
8. Academic and research management modules, tables, forms and uploads.
9. Institutional Report Builder.
10. Responsive and accessibility refinement.
11. Full regression and final review.

After each phase:

- List files changed.
- Explain the visual changes.
- State which existing behaviours were preserved.
- Run the relevant lint, type-check and tests using actual project scripts.
- Inspect changed screens in the browser.
- Check console errors.
- Inspect the Git diff for unrelated modifications.
- Record failures and remaining risks honestly.

Do not claim that a screen or workflow passed if it was not actually tested.

## 11. Acceptance criteria

The redesign is acceptable only when:

- All eight dashboard tabs remain available.
- All existing sidebar modules and routes remain available to the same authorised users.
- Authentication, session handling, RBAC and module visibility are unchanged.
- Existing API contracts, data sources and calculations are unchanged.
- Global and local filter behaviour matches this specification.
- IPR calendar-year filtering remains independent where required.
- Demographic suppression remains enforced.
- Pending CoE and HR ERP integrations are not replaced with invented data.
- Existing uploads, forms, tables, drill-downs and report workflows remain functional.
- Report exports continue using the existing snapshot and export logic.
- Responsive and accessibility checks are performed.
- Lint, type-check, tests and build results are reported.
- Git diff is reviewed for unintended changes.

## 12. Explicit exclusions

This specification does not authorise:

- Backend redesign.
- Database redesign.
- API redesign.
- Authentication or RBAC redesign.
- New business rules or calculations.
- New integrations.
- Removal of existing functions.
- A dark theme in this initial release.
- Drag-and-drop personal dashboard editing.

If a requirement cannot be delivered without violating an exclusion, explain the dependency and propose a safe presentation-only alternative.
