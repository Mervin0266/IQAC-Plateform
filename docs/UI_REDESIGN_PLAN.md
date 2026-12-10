# IQAC Platform — Phased Frontend UI/UX Redesign Implementation Plan

**Generated:** 2026-12-04 | **Status:** Corrected & Verified Phase 0 Documentation  
**Source of Truth:** `AGENTS.md`, `GEMINI.md`, `.agents/rules/*`, `.agents/skills/iqac-ui-redesign/references/{iqac-design-spec,feature-preservation}.md`, `docs/UI_COMPONENT_MAP.md`, and `docs/UI_REGRESSION_CHECKLIST.md`.  
**Strict Rule:** Presentation and safe UI composition only. Do not mix functional repairs with visual passes. Never modify backend code, database schemas, API contracts, auth, RBAC (`permissions.ts`, `RoleBasedRoute.tsx`), or business calculations.

---

## 1. Governing Decisions & Scope Policies

### 1.1 Progressive Colour Migration & Palette Policy
- **Approved CHRIST Palette:** Primary `#2957A4` (CHRIST Blue), Accent `#D2AE6D` (CHRIST Gold), Text `#201E1E` (CHRIST Charcoal), Light-first SaaS canvas (`#F8FAFC`), white cards (`#FFFFFF`), neutral borders (`#E2E8F0`), Inter typography, zero `bg-gradient-to-*`, and replace unnecessary dark `bg-slate-900` dashboard panels consistently with the light theme.
- **Phase Scoping Rule:** Phase 1 updates central CSS design tokens (`src/styles/`) and shared `design-system` UI primitives only. Hardcoded legacy colours (`#2855B9`, `#2f4692`, `#1C355B`, `#0B132B`) inside module components must be addressed **progressively in their respective phases**.
- **Prohibitions:** **Global search-and-replace is strictly prohibited.** Preserve meaningful status colours, semantic alert states, and multi-series Recharts differentiation (do not limit charts to blue+gold only). Keep Gold `#D2AE6D` contrast-safe (never use raw gold for small body text on white). Do not apply blanket styling edits to unrelated public pages outside approved scope.

### 1.2 Architectural Decisions (1–4)
1. **Decision 1 — Dashboard Data Gaps:** Bind existing `analyticsData` and existing API response fields *only where those fields actually exist*. Explicitly separate **live data**, **static/reference data**, **integration-pending notices (`CoE API`, `HR ERP`)**, and **incomplete workflows** (`AnalysisBuilderView`'s `Save Widget` `console.log` remains incomplete — do not add backend persistence or fabricate data).
2. **Decision 2 — `DashboardWorkspaceProvider` Scope:** Mount React Context `DashboardWorkspaceProvider` at `DashboardLayout.tsx` (above `/dashboard/*` child routes so in-memory state survives `/dashboard` <-> `/dashboard/*` route switches during the authenticated session). **Do not introduce `sessionStorage` initially.** Only `DashboardPage` and the dedicated Report Builder workspace may consume dashboard filter state; management modules (`PublicationsPage`, `FacultyDetailsPage`, `StudentDetailsPage`, etc.) must **never** import, consume, or inherit those filters. Keep per-tab local filters and IPR calendar-year filtering independent.
3. **Decision 3 — Full-Page Report Builder (`/dashboard/report-builder`):** Provide a dedicated full-page workspace at proposed route `/dashboard/report-builder` *(currently absent from `App.tsx`, `permissions.ts`, and `Sidebar.tsx`)*. Must **verify permission guard wiring before Phase 9** using existing `canGenerateReports` (`usePermissions` / `useCan` / `hasFeatureAccess`) without modifying `permissions.ts`, preserving `admin`, `authority`, `hod`, `coordinator` report access while keeping `faculty` blocked (`canGenerateReports: false`). Keep `ResearchReportGeneratorDialog` separate and untouched in logic.
4. **Decision 4 — Sidebar, `AppShell`, Unused Components & CSS Consolidation:** Preserve existing routing and layout architecture without forcing unrelated pages into one identical layout. Keep `AppShell` (`34` consumers) and direct `Sidebar` (`10` consumers) tracked cleanly. Consolidate CSS variables around `src/styles/index.css`, `default_theme.css`, and `globals.css` only after verifying cascade order and consumers. Keep `DataTable` (`0` consumers) as-is (do **not** prescribe migrating all modules to `DataTable`), and do **not** delete the `13` unused legacy components.

---

## 2. Verification Commands & Baseline State (`package.json` & Git)

- **Actual Package Manager & Scripts (`pnpm` / `pnpm-lock.yaml`):**
  ```powershell
  # TypeScript check (baseline verified: exit 0)
  npx tsc --noEmit

  # Production Vite build
  pnpm run build

  # Runtime servers for live Chrome verification
  pnpm run dev:src/app/backend   # http://localhost:5000
  pnpm run dev                   # http://localhost:5173
  ```
- **Explicit Gaps in Root `package.json`:** No `lint` script and no frontend unit/e2e `test` script exist (never claim they ran). Backend has 41 standalone `.js`/`.cjs` test scripts in `src/app/backend/tests/`.
- **Recorded Git Baseline Integrity:** Working tree has **31 pre-existing tracked changes** (`28` modified files including `25` component `.tsx` files + `3` `.agents` files; `3` deleted files including `src/styles/theme.css`) plus `19` pre-existing untracked items (`AGENTS.md`, `GEMINI.md`, `.agents/*`, `docs/design-reference/`, `facultyNormalizers.ts`) and `3` Phase 0 docs. Compare every phase diff against this exact recorded baseline; never classify pre-existing edits as redesign regressions and never expect an empty `git status` tree.

---

## 3. Protected Files vs. Approved Presentation Targets *(Aligned Inventory)*

### Completely Protected *(Zero Modifications Permitted)*
`src/app/backend/**` (server, controllers, SQL, migrations, scripts, tests), database-related source, `src/app/contexts/{AuthContext,SystemConfigContext}.tsx`, `src/app/config/{permissions,queryClient}.ts`, `src/app/components/routing/{ProtectedRoute,RoleBasedRoute}.tsx` *(any future visual-only update to `RoleBasedRoute` requires explicit separate authorization + RBAC regression verification)*, `src/app/services/*.ts`, business-logic `src/app/hooks/*.ts` & `src/app/hooks/queries/*.ts`, `src/app/utils/*.ts`, `src/app/report-builder/reportFieldCatalog.ts`, `src/app/types/*.ts`, `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `tsconfig*.json`, deployment config, `.env*`, and `13` unused legacy components (do not delete).

### Narrowly Scoped Presentation Targets *(Phase-by-Phase Only After Approval)*
- `src/styles/{index,default_theme,globals}.css` (and `index.html` only if updating `theme-color`) — **Phase 1**
- `src/app/components/design-system/*.tsx` (UI primitives in **Phase 1**; `AppShell.tsx` in **Phase 2**; `DataTable` remains optional — zero forced migration)
- `src/app/components/{Sidebar,SearchBar,NotificationDropdown}.tsx` (**Phase 2**) and `FilterBar.tsx` (**Phase 8A**)
- `src/app/components/layouts/DashboardLayout.tsx` — **Phase 3 only**, solely for mounting `DashboardWorkspaceProvider` *(all existing routes, auth, and RBAC behavior unchanged)*
- `src/app/contexts/DashboardWorkspaceContext.tsx` *(new **Phase 3** in-memory session Context — no `sessionStorage`)*, `src/app/components/DashboardPage.tsx`, `analytics/*.tsx`, `dashboard/IprDashboardSection.tsx` (**Phases 3–7**)
- Module pages/modals (`UI_COMPONENT_MAP.md §K–M`), `BulkUploadDialog.tsx`, `InstitutionalReportGeneratorDialog.tsx`, `SectionAccordionList.tsx` strictly inside their scheduled **Phases 8–10**
- `src/app/App.tsx` — **Phase 9 only**, solely for dedicated `/dashboard/report-builder` route registration and routing composition *(preserving all existing routes, authentication, and authorization behavior)*
- `src/app/components/routing/NotFoundPage.tsx` — **Phase 10 only** *(presentation tokens only — no route changes)*

---

## 4. Phased Implementation Plan (Phases 1–11)

---

### PHASE 1 — Design Tokens & Shared UI Primitives
- **Objectives:** Establish CHRIST `#2957A4` / `#D2AE6D` / `#201E1E` tokens and light-first styling strictly across central CSS design tokens and shared `design-system` UI primitives without altering routing, authentication, authorization, dashboard data wiring, backend code, or module workflows.
- **Exact Components Involved:** CSS tokens (`index.css`, `default_theme.css`, `globals.css`), `PageHeader` (`31` consumers), `StatCard` (`34` consumers), `StatusBadge` (`5`), `FilterToolbar` (`2`), `FormPrimitives` (`FormField`, `FormInput`, `FormSelect`, `FormTextarea`, `FormModal` — `2`), `DetailDrawer` (`1`), `ConfirmDialog` (`2`), `SectionCard` (`2`), `DataTable` (`0`), `VirtualizedTableBody` (`1`). *(Strictly excluded: `RoleBasedRoute.tsx`, `ProtectedRoute.tsx`, `permissions.ts`, `NotFoundPage.tsx` [moved to Phase 10], routing, and module workflows.)*
- **Files Likely to Change:** `src/styles/{index,default_theme,globals}.css`, `src/app/components/design-system/{PageHeader,StatCard,StatusBadge,FilterToolbar,FormPrimitives,DetailDrawer,ConfirmDialog,SectionCard,DataTable,VirtualizedTableBody}.tsx`.
- **Dependencies:** Approved Phase 0 docs; inspect cascade order between `default_theme.css` and `globals.css` before consolidating.
- **Existing Logic Preserved:** All exported props & signatures, `StatCard` click-throughs & hover/Escape popover behavior, `StatusBadge` keyword matching, `VirtualizedTableBody` TanStack Virtual spacers, `FormModal` submit flow.
- **Risks:** Wide blast radius on `StatCard` (`34`) and `PageHeader` (`31`) outer spacing; fixing nested `tabIndex={0}` inside `<button>` in `StatCard.tsx:301–316` without breaking KPI clicks or hover popovers; ensuring `#D2AE6D` meets AA contrast; not deleting CSS files prematurely before cascade check.
- **Test Requirements:** `npx tsc --noEmit`, `pnpm run build`, live Chrome inspection on `/`, `/login`, `/dashboard`, `/dashboard/faculty-details`, `/dashboard/student-details` (`1440px`, `390px`), zero console errors, `git diff` vs recorded baseline.
- **Completion Criteria:** Computed tokens show `#2957A4`/`#D2AE6D`/`#201E1E`; zero `RoleBasedRoute`, `ProtectedRoute`, `NotFoundPage`, route, auth, or data-wiring edits; screenshots & baseline diff verified.

---

### PHASE 2 — Application Shell & Sidebar
- **Objectives:** Redesign `AppShell` and `Sidebar` chrome with clean institutional navigation styling, crisp active states, consistent `lucide-react` icons, and accessible tablet/mobile collapsible navigation.
- **Exact Components Involved:** `AppShell` (`34` consumers), `Sidebar` (`10` direct consumers), `SearchBar`, `NotificationDropdown`.
- **Files Likely to Change:** `src/app/components/design-system/AppShell.tsx`, `src/app/components/{Sidebar,SearchBar,NotificationDropdown}.tsx` *(inspect the `9` direct `Sidebar` page consumers separately per Decision 4 — do not force unrelated pages into one rigid layout)*.
- **Dependencies:** Phase 1 tokens & primitives.
- **Existing Logic Preserved:** `useSidebarWidth` desktop drag (`224px`–`360px`, default `256px`), keyboard resize (`ArrowLeft`/`ArrowRight`/`Home`/`End`), double-click reset, `iqac-sidebar-width` storage; RBAC + `SystemConfigContext` nav filtering; `SearchBar` keyboard navigation; `NotificationDropdown` 30s visibility-aware polling & mark-read; Home/Admin/Logout triggers.
- **Risks:** Direct `Sidebar` consumers (`10`) vs `AppShell` (`34`) layout desync or double `margin-left` at `768px`/`390px`; clipped notification popover.
- **Test Requirements:** `npx tsc --noEmit`, Chrome test of desktop drag/keyboard/double-click resize, mobile drawer open/Escape close, SearchBar, Notifications, and RBAC visibility (`admin` vs `faculty`), `git diff`.
- **Completion Criteria:** All existing menu items/shortcuts preserved; zero horizontal overflow on desktop/tablet/mobile; zero console errors.

---

### PHASE 3 — Dashboard Navigation & Hybrid Filter Architecture
- **Objectives:** Build the 8-tab horizontal header with `More`/overflow menu on smaller screens, mount `DashboardWorkspaceProvider` in React Context at `DashboardLayout` (preserving in-memory session filters with **no `sessionStorage`**), and implement hybrid `UniversalFilterBar` (`All Filters` drawer toggle, default 4 academic years + All years option, explicit `Apply` on complex multi-selects, active-scope summary).
- **Exact Components Involved:** `DashboardLayout`, `DashboardWorkspaceContext` *(new)*, `DashboardPage`, `UniversalFilterBar`.
- **Files Likely to Change:** `src/app/components/layouts/DashboardLayout.tsx`, `src/app/contexts/DashboardWorkspaceContext.tsx` *(new)*, `src/app/components/DashboardPage.tsx`, `src/app/components/analytics/UniversalFilterBar.tsx`.
- **Dependencies:** Phase 2 (`AppShell` & routing).
- **Existing Logic Preserved:** All 7 filter dimensions, full-scope dropdown options, parent->child clear logic, domain filter semantics (`Academic Level`, `Indexing Tier`, `Graduating Batch`), existing API calls (`/api/institutional-analytics/*` + `useDashboardData`), Report Builder scope handoff, and strict isolation (management modules never import/consume `DashboardWorkspaceProvider`).
- **Risks:** Filter Context re-render loops triggering extra fetches; leaking filter state across logout (`AuthProvider` boundary / reset check needed); hardcoding stale year lists.
- **Test Requirements:** `npx tsc --noEmit`, `pnpm run build`; test `/dashboard` -> `/dashboard/publications` -> `/dashboard` retention (without `PublicationsPage` inheriting dashboard filters), parent->child cascades, auto-apply vs `Apply`, per-tab independent local filters, and `More` tab overflow at `768px`/`390px`.
- **Completion Criteria:** In-memory session filter persistence & strict dashboard/Report-Builder-only scope verified in browser and code review.

---

### PHASE 4 — Executive Overview (Tab 1)
- **Objectives:** Redesign Tab 1 into a clean light-first executive overview, replacing the dark `bg-slate-900` Institutional Hierarchy panel (`lines 274–311`) with light-theme surfaces, applying `#2957A4`/`#D2AE6D` + restrained multi-series chart colours, and clearly distinguishing live filtered KPIs from fixed reference benchmarks.
- **Exact Components Involved:** `ExecutiveOverviewView`, `DashboardPage` chart tooltips/donut helpers.
- **Files Likely to Change:** `src/app/components/analytics/ExecutiveOverviewView.tsx`, `src/app/components/DashboardPage.tsx`.
- **Dependencies:** Phase 3.
- **Existing Logic Preserved:** All 6 clickable KPI cards & module navigation targets, 2 dual-axis `BarChart`s, hierarchy counts, 6 workspace navigation cards + live footers, and fixed `NAAC 3.74/A++`, `NIRF`, `Strategic Plan 2025–30`, `NAAC 7-Criteria` benchmarks.
- **Risks:** Dual-axis tick/legend collision on narrow screens; inaccessible hover KPI breakdown popovers.
- **Test Requirements:** `npx tsc --noEmit`; verify all 6 KPI clicks, 6 workspace card clicks, hierarchy metrics, benchmark distinction, and keyboard/touch KPI popovers in Chrome (`1440px`–`390px`).
- **Completion Criteria:** Light-first alignment complete; live vs. reference metrics clearly tagged; zero console errors.

---

### PHASE 5 — Explore Analytics (Tab 2: 7 Domains + IPR Section)
- **Objectives:** Present 7 domain tabs (`Student`, `Academic Performance`, `Teaching Faculty`, `Non-Teaching Staff`, `Research & Innovation`, `Placements & Internships`, `Achievements & Outreach`) cleanly with domain-relevant global filters promoted and independent IPR subviews.
- **Exact Components Involved:** `ExploreAnalyticsView`, `IprDashboardSection`.
- **Files Likely to Change:** `src/app/components/analytics/ExploreAnalyticsView.tsx`, `src/app/components/dashboard/IprDashboardSection.tsx`.
- **Dependencies:** Phase 3 (`DashboardWorkspaceProvider` per-tab & per-domain local filter persistence).
- **Existing Logic Preserved:** All 7 domains, KPIs, Dept Ratios table, **expected CoE API (`academics`) & HR ERP (`staff`) pending notices** (no fabricated data), plus `IprDashboardSection` `Overview`/`Patents`/`Copyrights`, **independent `calendarYear` filter**, `attributionBasis` (`original`/`current`), `compareDepartments`, and record drill-down modal (`/api/institutional-analytics/ipr`). Per Decision 1, label/handle mixed fallback slices (`217–220`, `542–549`) strictly without inventing API fields.
- **Risks:** Coupled `calendarYear` vs global AY confusion; wide Departmental Ratios table causing page overflow.
- **Test Requirements:** `npx tsc --noEmit`; test all 7 domains, expected pending integration notices (distinguished from API failures), IPR views, calendar year switch, compare mode, and drill-down modal.
- **Completion Criteria:** IPR calendar-year independence confirmed; CoE/HR ERP pending states preserved accurately.

---

### PHASE 6 — Diversity & Inclusion (Tab 3) & Comparison Studio (Tab 4)
- **Objectives:** Redesign Diversity & Inclusion charts/population tabs and elevate Comparison Studio into an analytical comparison workspace.
- **Exact Components Involved:** `DiversityAnalyticsView`, `ComparisonStudioView`.
- **Files Likely to Change:** `src/app/components/analytics/{DiversityAnalyticsView,ComparisonStudioView}.tsx` *(plus passing existing `analyticsData` fields from `DashboardPage.tsx` ONLY where those fields already exist, per Decision 1)*.
- **Dependencies:** Phase 3.
- **Existing Logic Preserved:** 3 population views (`students`, `faculty`, `staff`), **mandatory `< 5` demographic suppression policy** (no reconstruction via totals, charts, filters, or tooltips), all 5 comparison modes (`Single Metric`, `Multi-Metric Matrix`, `Normalized per Faculty/SFR`, `Institutional Rankings`, `Target vs Actual` Cycle 4 benchmarks), department chips, Select All, Reset. Static baseline slices remain explicitly noted where live data does not exist.
- **Risks:** Exposing `< 5` counts through Recharts custom tooltip payloads; unintentionally altering normalized SFR/faculty formulas.
- **Test Requirements:** `npx tsc --noEmit`; verify `< 5` suppression in DOM/tooltips and test all 5 comparison modes + chips at `1440px` & `390px`.
- **Completion Criteria:** Privacy rules intact; all 5 comparison modes functional with zero fabricated calculations.

---

### PHASE 7 — Analysis Builder (Tab 5), Metric & Formula Studio (Tab 6), My Dashboards (Tab 7) & Data Governance (Tab 8)
- **Objectives:** Contrast visual step-based `AnalysisBuilderView` from developer/editor-style `MetricFormulaStudioView`, modernize `MyDashboardsView` cards, and organize `DataQualityGovernanceView` as a compliance workspace.
- **Exact Components Involved:** `AnalysisBuilderView`, `MetricFormulaStudioView`, `MyDashboardsView`, `DataQualityGovernanceView`.
- **Files Likely to Change:** `src/app/components/analytics/{AnalysisBuilderView,MetricFormulaStudioView,MyDashboardsView,DataQualityGovernanceView}.tsx`.
- **Dependencies:** Phases 1 & 3.
- **Existing Logic Preserved:** 5-step Analysis Builder + live preview + Save modal *(record `DashboardPage.tsx:572-574` `Save Widget` `console.log` explicitly as an existing incomplete workflow per Decision 1 — do not invent persistence)*; Formula Studio metric metadata, 9 tokens (`total_publications`..`patents_granted`), `+ - * / ( )`, syntax/div-by-zero validation, built-in/user lists, `POST /api/institutional-analytics/custom-metrics`; My Dashboards 3 templates (`Executive Workspace`, `NAAC Criterion 3 Research Kit`, `Placement & Career Readiness`), widget removal, Add Custom Widget nav *(no drag-and-drop)*; Governance KPIs & module compliance review links *(use existing `analyticsData` only where present)*.
- **Risks:** Breaking formula token parser/validator or custom-metric API payload; drifting into drag-and-drop editing on Tab 7.
- **Test Requirements:** `npx tsc --noEmit`, `pnpm run build`; test builder steps, formula syntax/div-by-zero checks + save call, template switches, and governance deep links.
- **Completion Criteria:** Distinct UX between Tabs 5 & 6 verified; incomplete Save Widget clearly noted without unapproved changes.

---

### PHASE 8 — Common Tables, Forms, Upload Interfaces & Academic/Research Modules
- **Objectives:** Apply progressive colour & layout updates module-by-module across management screens while **preserving the existing operations supported by each module**: comfortable table density default + optional compact mode where appropriate, sticky headers where appropriate, contained horizontal scrolling, existing search/filters/pagination where supported, existing primary and secondary row actions, clearly separated bulk upload vs single entry, and short dialog vs dedicated form layouts. Do not add new search, filtering, sorting, pagination, CRUD, bulk operations, or column-management capabilities unless separately approved, and never force all pages to use `DataTable` (`0` consumers).
- **Sub-Batches & Files Likely to Change:**
  - **8A (Core Directories & Docs):** `FacultyDetailsPage.tsx`, `StudentDetailsPage.tsx`, `DepartmentDetailsPage.tsx`, `DepartmentalActivitiesPage.tsx`, `CourseFilesPage.tsx` (+ `FilterBar`, `DocumentTabs`, `DocumentGrid`).
  - **8B (Achievements & Outreach):** `AchievementsPage.tsx` (+ `AchievementFilters`, `AchievementTabs`, `AchievementGrid`, `AchievementDialog`, `EditRequestDialog`, `AddProjectButton`), `AwardsPage.tsx`, `PeriodicalsPage.tsx`, `ProfessionalDevelopmentsPage.tsx`, `InvitedTalksPage.tsx`, `EContentsPage.tsx`, `ClearModuleDataDialog.tsx`.
  - **8C (Research & Placements):** `ResearchPage.tsx`, `PublicationsPage.tsx` (`CitationsBulkUploadFlow`, `PublicationMetricsRefreshModal`), `PatentsPage.tsx`, `CopyrightsPage.tsx`, `SponsoredResearchPage.tsx`, `InternalResearchPage.tsx`, `ConsultancyProjectsPage.tsx`, `PlacementsInternshipsPage.tsx` (`DynamicFormFieldsRenderer`), `ResearchReportGeneratorDialog.tsx`, `ExchangeRateConfigDialog.tsx`.
  - **8D (Shared Bulk Upload Skin):** `BulkUploadDialog.tsx` (`5,783` lines — visual presentation/classes only across all **13 consumers**).
  - **8E (Quality, Static Showcases, Admin & Scoped Public Views):** `DynamicParameterMaster.tsx`, `RankingPage.tsx`, `StrategicPlanPage.tsx`, `DepartmentTrackingPage.tsx`, `CentreExcellencePage.tsx`, `IncubationsPage.tsx`, `IndustryConnectsPage.tsx`, `InternationalInteractionsPage.tsx`, `InfrastructureFacilitiesPage.tsx`, `CareerOutcomesPage.tsx`, `ResearchInnovationPage.tsx`, `PublicReportView.tsx`, `UserRolesPage.tsx`, `UserManagementPage.tsx`, `SystemAdminPortal.tsx` + `admin/Admin*.tsx` (`10` tabs).
- **Dependencies:** Phases 1–2; verify each sub-batch independently before moving on.
- **Existing Logic Preserved:** Student Register Number & 1st-year S&H rules & manual cohort upload; Faculty normalizers & `spreadsheetSanitizer`; Publication `empid_faculty_name_publication.xlsx`/`citations.xlsx`, `doi`, ISSN-first quartile & Admin metrics refresh; Patent/Copyright/Sponsored/Internal `/bulk/preview`, `/bulk/import`, `/template`, PI/Co-I rules, Start Date / Sanction Year derivations; `FDP`..`OTHERS` enums; `useExchangeRate` INR/USD `BigInt` math; `DynamicFormFieldsRenderer` conditional/archived fields; Admin Form Builder, backups, audit logs, FX override.
- **Risks:** Large single-file components + `25` pre-existing modified tracked files; breaking `useTableVirtualization` scroll container measurements in `BulkUploadDialog`/`FacultyDetails`/`StudentDetails`/`Publications`/`PlacementsInternships`; global regex replacement breaking domain status/chart colours.
- **Test Requirements:** `npx tsc --noEmit` + `pnpm run build` per milestone; browser verification of tables, search, pagination, row menus, single-entry forms, proprietary bulk previews, and `BulkUploadDialog` flows; `git diff` vs baseline.
- **Completion Criteria:** Every module matches design tokens with zero lost actions, columns, upload checks, or calculations.

---

### PHASE 9 — Institutional Report Builder (`/dashboard/report-builder`)
- **Objectives:** Deliver the approved dedicated full-page Report Builder workspace at `/dashboard/report-builder` with a full-width report preview, collapsible configuration panel, clear 5-step indicator (`Type & Format`, `Scope & Faculty`, `Content & Sections`, `Comparisons`, `Preview & Export`), and light-theme snapshot header (replacing `bg-slate-900`).
- **Exact Components Involved:** Full-page Report Builder workspace (`InstitutionalReportGeneratorDialog.tsx` presentation refactor / page wrapper), `SectionAccordionList.tsx`, `App.tsx` route mounting, `DashboardPage.tsx` navigation handoff. *(Keep `ResearchReportGeneratorDialog` separate and untouched in business logic.)*
- **Files Likely to Change:** `src/app/App.tsx` *(Phase 9 only — dedicated `/dashboard/report-builder` route registration and routing composition while keeping all existing routes/auth/RBAC unchanged)*, `src/app/components/InstitutionalReportGeneratorDialog.tsx` *(or modular UI view + backwards-compatible export)*, `src/app/components/report-builder/SectionAccordionList.tsx`, `src/app/components/DashboardPage.tsx`.
- **Dependencies:** Phase 8 + **Mandatory Pre-Phase-9 Action & Route Guard Verification:** verify both route access and action capabilities (`Generate/Export`, `Approve`, `Publish`) against existing `usePermissions`, `useCan`, `hasFeatureAccess`, and `InstitutionalReportGeneratorDialog.tsx` inside `ProtectedRoute` + `DashboardLayout` without modifying `permissions.ts` or bypassing authentication:
  - `admin`: existing report capabilities (access, generate/export, approve/publish).
  - `authority`: route access and generation/export (`canGenerateReports: true`); **no approval or publishing permissions** (`canApprove: false`).
  - `hod` & `coordinator`: existing report (`canGenerateReports: true`) and approval permissions (`canApprove: true`) per actual implementation.
  - `faculty`: **blocked** from Report Builder (`canGenerateReports: false`, `canApprove: false`).
- **Existing Logic Preserved:** Pre-seeded filter scope from `DashboardWorkspaceProvider`, frozen timestamped snapshot IDs, freshness strip, Data Quality & Reconciliation validation, `Draft`->`Published` approval state, `Refresh Data`, `Save Template` / history, `reportFieldCatalog` constraints (`Summary` / `Analytical` / `Detailed`), **PDF / DOCX / PPTX** exports off the exact same frozen snapshot, currency snapshot, and audit logging.
- **Risks:** Non-admin `hod`/`coordinator` hitting `"Unauthorized Module Access"` if routed naively via `RoleBasedRoute` without checking `canGenerateReports`; accidentally exposing approve/publish controls to `authority`; breaking `DashboardWorkspaceProvider` scope continuity.
- **Test Requirements:** `npx tsc --noEmit`, `pnpm run build`; test route access, all 5 steps, panel collapse/expand, Refresh Snapshot, Save Template, Draft/Published approval/publishing vs read-only export, and PDF/DOCX/PPTX downloads across `admin`, `authority`, `hod`, `coordinator`, and verify `faculty` remains blocked; verify `ResearchReportGeneratorDialog` separately.
- **Completion Criteria:** Dedicated `/dashboard/report-builder` route and distinct access/action capabilities verified cleanly with zero RBAC regression.

---

### PHASE 10 — Responsive Design, Accessibility & Interaction Refinement
- **Objectives:** Verify and polish responsive layouts and accessibility across `1440px`, `1280px`, `768px`, and `390px` viewports, plus align [NotFoundPage.tsx](file:///c:/mervin/Academics/christ/projects/IQAC/IQAC-Platform/src/app/components/routing/NotFoundPage.tsx) presentation tokens (`#2957A4`/`#201E1E`) without changing route fallback behavior.
- **Exact Components Involved:** `design-system/*`, `Sidebar`, `DashboardPage` + 8 tabs, `UniversalFilterBar`, module tables/dialogs/upload panels, Report Builder, public portal, `NotFoundPage`.
- **Files Likely to Change:** Presentation refinements in affected CSS/component files + `src/app/components/routing/NotFoundPage.tsx`.
- **Dependencies:** Phases 1–9 complete.
- **Existing Logic Preserved:** No hidden mobile columns/data/actions; keyboard/touch equivalents for every hover card.
- **Risks:** Overflow on narrow tables/charts; clipped Radix popovers/menus; focus-trap or Contrast misses on gold/secondary states.
- **Test Requirements:** Chrome viewport testing (`1440px`, `1280px`, `768px`, `390px`), keyboard navigation (`Tab`, `Enter`, `Space`, `Escape`), contrast verification, `prefers-reduced-motion` check, `npx tsc --noEmit`.
- **Completion Criteria:** Zero page-wide horizontal overflow, zero clipped popovers, and verified keyboard/touch usability on all viewports.

---

### PHASE 11 — Full Regression Testing & Final Acceptance Review
- **Objectives:** Execute `docs/UI_REGRESSION_CHECKLIST.md` completely across all 6 roles, capture visual evidence vs baseline, verify protected files untouched and pre-existing user changes preserved, and compile final handoff report.
- **Dependencies:** Phases 1–10 complete.
- **Test Requirements:** Final `npx tsc --noEmit`, `pnpm run build`, complete browser role/route/filter/upload/export verification + console-error inspection + full `git status` & `git diff` audit vs Phase 0 recorded baseline.
- **Completion Criteria:** All 16 Final Acceptance Criteria verified honestly; pre-existing RBAC/static/integration gaps accurately reported separately from redesign changes.
