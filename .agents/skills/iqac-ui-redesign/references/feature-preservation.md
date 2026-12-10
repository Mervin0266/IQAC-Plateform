# IQAC Platform — Existing Feature Preservation Inventory

**Document purpose:** This inventory records the existing IQAC Platform functionality that must remain intact during the frontend UI/UX redesign.

**Status:** Prepared from the feature and code-structure descriptions supplied for this project. Antigravity must verify exact file paths, route paths, API hooks and implementation details against the current checked-out source before editing. Do not invent route names or assume an endpoint exists unless the code confirms it.

**Known route explicitly identified:** `/dashboard` (`DashboardPage.tsx`). Other module routes must be discovered from the current router configuration and recorded in `docs/UI_COMPONENT_MAP.md` before implementation.

---

## 1. Preservation contract

The task is a frontend presentation redesign. Preserve all existing:

- Routes and navigation destinations.
- Backend services and database schemas.
- API endpoints, request/response contracts and data-fetching behaviour.
- Authentication, session handling, authorization, RBAC and module visibility.
- Business logic, calculations, formulas and metric definitions.
- Filters, filter dependencies, persistence and scope semantics.
- Charts, tables, drill-downs and supported interactions.
- Form fields, validation, defaults and submission behaviour.
- Single-entry and bulk-upload workflows.
- Report configuration, validation, snapshots, templates, approvals and exports.
- Loading, empty, error and success states.
- Existing integrations and integration-pending notices.

Do not remove or replace a feature because it is difficult to redesign. Do not replace real data with mock data. Do not change a protected behaviour to make the new layout easier to implement.

## 2. Application routing and component inventory

### Known dashboard route and components

The dashboard route is `/dashboard` and its main page component is `DashboardPage.tsx`.

The existing dashboard component inventory includes:

- `DashboardPage.tsx`
- `Sidebar.tsx`
- `UniversalFilterBar.tsx`
- `ExecutiveOverviewView.tsx`
- `ExploreAnalyticsView.tsx`
- `DiversityAnalyticsView.tsx`
- `ComparisonStudioView.tsx`
- `AnalysisBuilderView.tsx`
- `MetricFormulaStudioView.tsx`
- `MyDashboardsView.tsx`
- `DataQualityGovernanceView.tsx`
- `InstitutionalReportGeneratorDialog.tsx`
- `IprDashboardSection.tsx`
- `SectionAccordionList.tsx`

**Required source audit:** Confirm the exact current paths, exports, imports, route registration, component consumers and line locations. These filenames are known from the project's described component inventory; their directory paths must not be guessed.

### Route preservation procedure

1. Inspect the existing React Router setup and route definitions.
2. Export a complete route inventory to `docs/UI_COMPONENT_MAP.md`.
3. Record which roles can access each route using the existing authorization logic.
4. Preserve route names, parameters, navigation behaviour, guards and redirects.
5. Do not create replacement routes or hardcode a new navigation map.
6. Test every affected route after changes.

Do not infer management-module URL paths from their display labels.

## 3. Application shell and sidebar features

Preserve the current sidebar and shell behaviour:

- User context card with avatar/name/role/department/scope fields as currently implemented.
- Global quick search.
- Role-based and module-configuration-based navigation visibility.
- Notification entry.
- Dashboard home entry.
- Administration shortcut.
- Sign-out behaviour.
- Desktop sidebar width and resize behaviour.
- Drag-to-resize, keyboard resize and double-click reset where currently implemented.
- Active route highlighting and navigation destinations.

### Existing navigation groups and items

Preserve all currently configured items and their existing route targets and permissions.

**Overview**

- Dashboard.

**Academics & Research**

- Achievements: Awards, Periodicals.
- Faculty Management: Faculty Details, Professional Developments, Invited Talks, E-Contents.
- Student Details.
- Department Details.
- Departmental Activities.
- Research & Innovation:
  - Research Metrics Grid.
  - Consultancy Projects.
  - Publications.
  - Sponsored Research: External and Internal.
  - IPRs: Patents and Copyrights.
- Placements & Internships:
  - Placements.
  - Internships.

**Quality & Accreditation**

- NAAC Accreditation.
- NBA Tracking.
- Rankings: NIRF, India Today MDRA, THE, QS India Rank.
- Centre of Excellence.
- Strategic Plan.

**Administration — System Admin only**

- System Administration V2.0:
  - Users.
  - Roles & Permissions.
  - Form Builder.
  - Academic Hierarchy Structure.
  - System Config.
  - Exchange Rate Management.
  - Module Management.
  - Backups.
  - Audit Logs.
- User Roles & Permissions.
- User Management.

Do not remove duplicate-looking entries without confirming the actual route and purpose. Some may be separate legacy or administrative destinations.

## 4. Dashboard page and shared filters

### Dashboard header

Preserve:

- Institutional identity and breadcrumbs.
- Title: “Institutional Intelligence & Analytics Platform”.
- Existing accreditation badge/content: “Accreditation Cycle 4 • Grade A++” where the actual implementation currently displays it.
- Supporting summary text.
- Generate Report action.
- Refresh action.

Generate Report currently opens the five-step `InstitutionalReportGeneratorDialog` and pre-seeds active Campus, School, Department and Academic Year scope. Preserve the pre-seeding behaviour.

Refresh currently refetches dashboard summary stats, `/api/institutional-analytics/dashboard` and custom metric formulas. Preserve the existing refresh scope and API behaviour.

### Global filters

The `UniversalFilterBar.tsx` currently represents seven cascading filter dimensions:

1. Campus.
2. School/Faculty.
3. Department.
4. Academic Years (multi-select).
5. Academic Level.
6. Graduating Batch.
7. Indexing Tier.

Preserve the cascading relationships, filter data sources and currently supported values. Existing Academic Year data was described as AY 2020–21 through AY 2026–27, with quick toggles for “All Academic Years (7)” and “Default 4 Years”. Verify the currently available years from source/API data; do not hardcode stale year lists into the redesign.

Preserve:

- Global filter scope across all eight dashboard tabs.
- Local filters that further narrow, rather than replace, global scope.
- Independent persistence of local filters per tab.
- Dashboard-only filter persistence scope.
- Filter retention during the current dashboard session when leaving and returning.
- Parent/child filter dependency handling.
- Active scope summary.
- Reset actions.
- Relevant filter visibility and All Filters expansion.
- Automatic application of simple filters.
- Apply action for complex multi-select filters where implemented.
- Filter options based on the full relevant data scope, not only the current paginated rows.

Do not automatically apply dashboard filters to independent management modules.

### Special filter semantics

- IPR calendar-year filter must remain independent from Academic Year where appropriate.
- Student analytics uses Academic Level as its relevant dimension.
- Research analytics uses Indexing Tier as its relevant dimension.
- Placement analytics uses Graduating Batch as its relevant dimension.

## 5. Dashboard — eight tabs and all existing content

### 5.1 Executive Overview

Preserve six clickable KPI cards:

- Enrolled Students.
- Full-Time Faculty, including SFR.
- Publications, including Scopus/Web of Science breakdown where supported.
- Total Citations.
- Extramural Grants, including INR Crores/Lakhs presentation.
- Placement Rate, including Average CTC in LPA.

Preserve KPI click-through navigation to the relevant management modules.

Preserve:

- Annual multi-year institutional progression chart (students vs publications and placements, including existing dual-axis behaviour).
- Department comparative distribution chart (students vs teaching faculty, including existing dual-axis behaviour).
- University hierarchy: campuses, schools, departments, programs and academic levels.
- Six quality-management workspace cards with live stats:
  - Student Details.
  - Faculty Details.
  - Research Publications.
  - Extramural Research Grants.
  - Campus Placements.
  - Accreditation Master (NAAC/NBA).
- Accreditation and ranking reference benchmarks.
- NAAC SSR grade A++ and 3.74 CGPA reference as currently represented.
- NIRF overall #63 and discipline references (Engineering #76, Management #58, Law #19) as currently represented.
- Strategic Plan 2025–30.
- NAAC seven-criteria standing and target scale/tooltips.

These benchmark values are existing described content, not instructions to hardcode or update them. Verify current source values and retain their current meaning. Keep fixed/reference benchmarks visually distinct from live filtered metrics.

### 5.2 Explore Analytics

Preserve all seven domains.

**Student Analytics**

- Enrolled, UG, PG and doctoral KPIs.
- Enrolment by academic-level bar chart.
- Gender ratio donut chart.

**Academic Performance**

- Preserve the current notice that examination/CGPA metrics await CoE API integration.
- Do not display fabricated academic performance values.

**Teaching Faculty**

- Total faculty.
- PhD qualified.
- Professors/Associate Professors.
- Assistant Professors.
- Cadre chart.
- Gender chart.
- Departmental Academic & Faculty Ratios table with Students, Faculty, SFR, PhD Holders and Average Experience.

**Non-Teaching Staff**

- Preserve HR ERP integration-pending notice.
- Do not fabricate non-teaching staff data.

**Research & Innovation — Research Analytics**

- Publications.
- Approved citations.
- Extramural grants.
- Consultancy inflow.
- Total patents.
- Periodicals.
- Annual publications/citations dual-axis trend.
- Journal-indexing donut.

**Research & Innovation — IPR**

- Overview, Patents and Copyrights views.
- Independent calendar-year filtering.
- Multi-department comparison.
- Original versus current department attribution.
- Interactive record drill-down modal.

**Placements & Internships**

- Unique Placed.
- Total Job Offers.
- Placement Rate.
- Average Package.
- Highest Package.
- Median Package.
- Compensation range breakdown in LPA.
- Leading corporate recruiters horizontal bar chart.

**Achievements & Outreach**

- Professional Development KPI.
- Invited Talks KPI.
- Awards & Honors KPI.
- E-Contents Developed KPI.
- Periodicals KPI.
- Existing live module-stat endpoints and click-throughs.

### 5.3 Diversity & Inclusion

Preserve three population tabs:

- Enrolled students.
- Teaching faculty.
- Non-teaching staff (subject to HR ERP integration status).

Preserve:

- Female representation KPI.
- Gender parity index KPI.
- National reach (states/UTs) KPI.
- International students/faculty metrics.
- Gender donut chart.
- State domicile horizontal bars.

**Privacy suppression is mandatory:** demographic cells/counts smaller than five display as `<5`. Do not expose suppressed counts through alternate charts, tooltips, filter combinations or derived totals.

### 5.4 Comparison Studio

Preserve department inclusion chips, Select All and Reset.

Preserve five modes and existing calculations:

1. Single Metric Comparison: Publications, Citations, Faculty, Students and Placed Students.
2. Multi-Metric Matrix: Publications, Faculty and Citations, retaining existing axis semantics.
3. Normalized per Faculty/SFR: Publications per Faculty, SFR and Grants per Faculty (INR Lakhs).
4. Institutional Rankings table: Citations, Faculty, Publications per Faculty and Placements.
5. Target vs Actual: NAAC seven criteria compared with Cycle 4 target.

### 5.5 Analysis Builder

Preserve the five-step widget designer:

1. Domain (seven existing domains).
2. Metric.
3. Group-by dimension (Department, Academic Year, Academic Level where supported).
4. Visualization (Bar, Line, Area, Donut, Table where supported).
5. Palette theme and optional title.

Preserve live preview and Save Widget to My Dashboards dialog. Preserve board selection and save behaviour.

### 5.6 Metric & Formula Studio

Preserve metric name, domain, unit, format and arithmetic expression editor.

Preserve the nine existing system tokens:

- `total_publications`
- `total_citations`
- `total_faculty`
- `total_students`
- `placed_students`
- `eligible_students`
- `sponsored_grants_lakhs`
- `consultancy_inflow_lakhs`
- `patents_granted`

Preserve operators: `+`, `-`, `*`, `/`, `(`, `)`.

Preserve:

- Token/operator palette.
- Expression syntax validation.
- Division-by-zero risk validation.
- Save of user metric.
- Built-in verified formulas list.
- User-created metric list.
- Existing API contract: `POST /api/institutional-analytics/custom-metrics`.

### 5.7 My Dashboards

Preserve board templates:

- Executive Workspace.
- NAAC Criterion 3 Research Kit.
- Placement & Career Readiness.

Preserve:

- Existing widgets.
- Individual widget removal.
- Add Custom Widget action to Analysis Builder.

Do not add drag-and-drop or user-defined visual layout customisation as part of this redesign.

### 5.8 Data Governance

Preserve KPIs:

- Overall Verification Rate.
- Faculty Profile Completeness.
- Pending Department Review.
- Supporting Proofs Attached.

Preserve module verification/proof compliance table for:

- Publications.
- Patents.
- Consultancy.
- Sponsored Grants.
- Placements.

Preserve approval rates, verification status and Review deep links.

## 6. Institutional Report Builder

Existing component inventory includes `InstitutionalReportGeneratorDialog.tsx` and `SectionAccordionList.tsx`. The redesign may visually change the dialog into a dedicated full-page workspace, but must preserve the same report-generation workflow and state semantics.

Preserve the five steps:

1. Type & Format.
2. Scope & Faculty.
3. Content & granular sections.
4. Comparisons.
5. Preview & Export.

Preserve:

- Initial scope pre-seeded from active Campus, School, Department and Academic Year filters.
- Immutable timestamped snapshot ID.
- Data freshness bar.
- Data Quality & Reconciliation validation.
- Approval tagging: Draft → Published.
- Refresh Data.
- Save Template.
- Granular section selection and accordion behaviour.
- PDF export.
- DOCX export.
- PPTX export.
- Frozen snapshot consistency across formats.
- Existing currency snapshot behaviour.
- Existing audit and approval behaviour.

Use a full-width preview and collapsible configuration panel. Do not modify report-generation calculations, snapshot creation, reconciliation, export payloads or export APIs.

## 7. Academic and research management modules

Preserve the following existing navigation modules and their current workflows. Exact routes and component paths must be mapped from the actual source code.

### 7.1 Student Details

Preserve current student data workflows, filters, table actions, upload and form behaviour. Known project rules that must not be lost:

- Register Number is the primary student identifier.
- First-year regular B.Tech/engineering UG department is Science & Humanities at admission.
- The intended destination department is known at admission.
- Student academic-year updates occur through single/bulk upload rather than automatic promotion.
- Second-year and later uploads add newly admitted students for the relevant academic year.
- Fill missing existing values only under the current import rules.
- Consolidate duplicates using Register Number under the current logic.
- Preserve gender filter and hover gender counts where currently implemented.

Do not change import/matching/promotion semantics during a visual redesign.

### 7.2 Faculty Management

Preserve:

- Faculty Details.
- Professional Developments.
- Invited Talks.
- E-Contents.
- Current faculty search, filter, form, upload and verification workflows.

E-Contents is under Faculty Management in the agreed navigation structure; preserve its existing functionality and route.

### 7.3 Publications

Preserve:

- Existing single-entry and bulk-upload workflows.
- Existing citation uploads and refresh behaviour.
- Existing file naming convention for citation files:
  - `empid_faculty_name_publication.xlsx`
  - `...citations.xlsx` as currently implemented.
- DOI field name `doi`.
- Publication year derived from Date of Publications as currently implemented.
- Quartile optionality and existing ISSN-first/title fallback logic where implemented.
- Existing journal metrics storage and refresh behaviour.
- Existing manual/monthly metric update behaviour.
- System Admin-only journal metrics/quartile refresh controls where currently enforced.
- Existing publication and citation API contracts.

Do not silently alter metric provenance, quartile verification or existing values.

### 7.4 IPRs — Patents and Copyrights

Preserve:

- Patents and Copyrights modules.
- Existing record fields and attribution.
- Existing calendar-year semantics in the dashboard analytics.
- Existing department association and historical/original attribution.
- Existing forms, tables and drill-down behaviour.

### 7.5 Consultancy Projects

Preserve:

- Existing project records and ownership.
- EmpId comma-separated owner mapping where currently implemented.
- Year derived from Start Date where currently implemented.
- Project type and current form/import rules.

### 7.6 Sponsored Research

Preserve:

- External Sponsored Research.
- Internal Seed Money.
- External PI/Co-I mapping semantics: first EmpId is PI and remaining EmpIds are Co-Is where currently implemented.
- Year derived from Sanction Year where currently implemented.
- Existing bulk-upload validation and missing-EmpId handling.

### 7.7 Achievements and Outreach

Preserve:

- Awards.
- Periodicals.
- Professional Developments.
- Invited Talks.
- E-Contents.

Preserve existing Program Type choices for Professional Developments and Invited Talks:

- FDP
- QIP
- WORKSHOP
- SEMINAR
- RESEARCH_COLLOQIUM
- OTHERS

Do not rename or normalise stored values as part of the UI redesign.

### 7.8 Placements and Internships

Preserve:

- Placements.
- Internships.
- Existing placement eligibility, batch, offer and compensation data semantics.
- Existing filters, reports, forms, uploads and click-throughs.

### 7.9 Department and institutional quality modules

Preserve:

- Department Details.
- Departmental Activities.
- NAAC Accreditation.
- NBA Tracking.
- NIRF.
- India Today MDRA.
- THE.
- QS India Rank.
- Centre of Excellence.
- Strategic Plan.

Preserve all existing section fields, records, relationships, forms and report paths.

## 8. Administration and permissions

Preserve the existing System Administration V2.0 features and permissions:

- Users.
- Roles & Permissions.
- Form Builder.
- Academic Hierarchy Structure.
- System Config.
- Exchange Rate Management.
- Module Management.
- Backups.
- Audit Logs.

Also preserve the separately listed User Roles & Permissions and User Management destinations where they exist.

System Admin-only visibility/access must remain enforced by the current authorization logic. Do not replace permission checks with frontend-only visual hiding or hardcoded role labels.

## 9. Common table, form, upload and interaction invariants

### Tables

Preserve existing columns, sorting, searching, filtering, pagination, selection, bulk actions, row actions, status, deep links and data semantics. A redesigned table may change visual presentation but must not silently remove capabilities.

### Forms

Preserve field definitions, field names, required/optional status, defaults, validation, dependency logic, conditional sections, error messages and submit handling.

### Bulk upload

Preserve accepted file types, templates, parsing, validation, duplicate handling, preview, user confirmation, progress, error reporting, success reporting and data submission behaviour.

### Single entry

Preserve all entry fields, validation, save/update semantics and success/error feedback.

### Buttons and links

Every visible interactive control must retain its existing action. Do not leave decorative or inert buttons that imply functionality.

### Loading and failure states

Preserve loading indicators, empty states, API failure handling, retries and success feedback where implemented.

## 10. Integrations and non-fabrication rules

Preserve existing integration status and data sources.

- Academic examination/CGPA analytics: CoE API integration is pending in the described implementation. Keep the pending notice; do not fabricate values.
- Non-teaching staff analytics: HR ERP integration is pending in the described implementation. Keep the pending notice; do not fabricate values.
- Publication metrics, quartiles, citation refresh and journal data: preserve existing configured provider/API behaviour and current error/availability handling. Do not assume external provider entitlements that the current application does not have.
- Currency conversion and exchange-rate management: preserve the existing implementation and admin controls. Do not change API keys, exchange-rate sources or calculation behaviour in this redesign.

Do not add, replace or reconfigure integrations as part of visual work.

## 11. Required source-code audit before implementation

Antigravity must complete and record these checks before editing:

1. Inspect the real React Router route tree and list every route.
2. Map each sidebar item to its exact route and component.
3. Locate the exact paths for all dashboard components listed above.
4. Identify shared components and every consumer.
5. Identify data-fetching hooks, API service files and contexts used by each screen.
6. Identify state ownership and persistence for global/local filters.
7. Identify table and form libraries and existing wrappers.
8. Identify upload handlers and validation modules.
9. Identify report snapshot/export code paths.
10. Identify role/permission guards and module visibility logic.
11. Inspect tests and record existing failures before changes.
12. Record exact lint, type-check, test and build scripts from package files.

Create/update `docs/UI_COMPONENT_MAP.md` with route, component, data source, filter, permission and regression-risk information.

## 12. Protected files and scope control

The following categories are protected from modification unless an explicit separate task authorises it:

- Backend services and controllers.
- Database schemas, migrations and SQL.
- API contract definitions and shared request/response schemas.
- Authentication and session infrastructure.
- Authorization/RBAC implementation.
- Environment files and secrets.
- Deployment configuration.
- Existing data calculations and business-logic services.

The precise paths are project-specific. Antigravity must discover and list the actual protected paths in `docs/UI_COMPONENT_MAP.md`; do not invent path names.

Frontend files may be modified only where the task is to change presentation or safely compose existing behaviour. If the agent cannot separate presentation from business logic in a file, it must explain the risk and propose a narrow approach.

## 13. Final preservation verification

At the end of each implementation phase, verify all affected items against this inventory.

At final completion, report:

- Every route checked.
- Every module checked.
- Every dashboard tab checked.
- Every filter behaviour checked.
- Every upload/form flow checked.
- Report snapshot and export checks performed.
- Role/permission checks performed.
- Existing integrations and pending notices preserved.
- Tests/build results.
- Any unverified items or remaining limitations.
- Any changes to protected files (ideally none).

Never claim that functionality is preserved unless it was inspected or tested. Record unverified items explicitly.
