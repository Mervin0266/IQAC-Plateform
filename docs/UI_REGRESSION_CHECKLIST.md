# IQAC Platform — Complete UI/UX Regression & Acceptance Checklist

**Generated:** 2026-12-04 | **Authority:** `AGENTS.md`, `.agents/rules/04-testing-and-verification.md`, `feature-preservation.md`, `visual-regression-testing`  
**Honesty Rule:** Never mark any check passing unless executed after the latest edit with zero failures and zero browser console errors. Compare all outcomes against the recorded Git & screenshot baseline.

---

## 1. Exact Pre-Redesign Git Baseline & Protected Files Gate

> **CRITICAL BASELINE NOTICE:** The pre-redesign working tree is **NOT** clean (`git status --short` has **31 pre-existing tracked diffs** + **19 pre-existing untracked items** + **3 Phase 0 docs**). Never reset, stage, commit, stash, restore, clean, or expect an empty working tree, and **never classify pre-existing edits as redesign regressions**. Compare every post-phase `git diff` strictly against this recorded baseline:

- **Pre-Existing Modified Tracked Files (`M` — `28`):**
  - Rules/Skills (`3`): `.agents/rules/functional-preservation.md`, `.agents/skills/iqac-ui-modernization/SKILL.md`, `.agents/skills/iqac-visual-qa/SKILL.md`
  - Source TSX (`25`): `src/app/components/{AchievementFilters,AchievementTabs,AchievementsPage,AwardsPage,CopyrightsPage,DepartmentalActivitiesPage,EContentsPage,FacultyDetailsPage,Header,IncubationsPage,IndustryConnectsPage,InfrastructureFacilitiesPage,InternalResearchPage,InternationalInteractionsPage,PatentsPage,PublicWebsite,ResearchInnovationTooltip,RoleIndicator,SponsoredResearchPage,UserManagementPage}.tsx`, `src/app/components/dashboard/{AchievementTrendsChart,AnnualReportsChart,DeptPerformanceRadar,UniversityHighlightsChart}.tsx`, `src/app/components/layouts/PublicLayout.tsx`
- **Pre-Existing Deleted Tracked Files (`D` — `3`):** `.agents/rules/fronted-design-system.md`, `.agents/rules/performance-and-testing.md`, `src/styles/theme.css`
- **Pre-Existing Untracked Paths (`??` — `19`):** `.agents/agents/`, `.agents/hooks.json`, `.agents/hooks/`, `.agents/mcp_config.json`, `.agents/rules/{01-project-protection,02-frontend-architecture,03-design-system,04-testing-and-verification,design-system,performance-testing}.md`, `.agents/skills/{iqac-ui-redesign,react-frontend-engineering,responsive-accessibility,visual-regression-testing}/`, `AGENTS.md`, `GEMINI.md`, `docs/design-reference/`, `src/app/utils/facultyNormalizers.ts`
- **Phase 0 Docs (`??` — `3`):** `docs/UI_COMPONENT_MAP.md`, `docs/UI_REDESIGN_PLAN.md`, `docs/UI_REGRESSION_CHECKLIST.md`

### Protected Files Integrity Check *(Must Have `0` Redesign Changes Across All Phases)*
- [ ] Zero edits in `src/app/backend/**` (server routes, controllers, models, SQL, migrations, tests, `.env*`).
- [ ] Zero edits in `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `tsconfig*.json`, deployment config, `.env*`.
- [ ] Zero edits in `src/app/contexts/{AuthContext,SystemConfigContext}.tsx`, `src/app/config/{permissions,queryClient}.ts`, `src/app/components/routing/{ProtectedRoute,RoleBasedRoute}.tsx`.
- [ ] Phase-scoped boundary check: `src/app/components/layouts/DashboardLayout.tsx` untouched except **Phase 3** (`DashboardWorkspaceProvider` mount only); `src/app/App.tsx` untouched except **Phase 9** (`/dashboard/report-builder` route registration & composition only); `src/app/components/routing/NotFoundPage.tsx` untouched in **Phase 1** (presentation alignment in **Phase 10** only). All existing routes, auth, and RBAC remain unchanged.
- [ ] Zero edits in `src/app/services/*.ts`, business-logic `src/app/hooks/*.ts` & `hooks/queries/*.ts`, `src/app/utils/*.ts`, `src/app/report-builder/reportFieldCatalog.ts`, `src/app/types/*.ts`.
- [ ] Zero deletions of the `13` unused legacy components (`StatsCards`, `GenericPage`, `Header`, `NAACAccreditation`, `PhDThesisStatus`, `DashboardHeader`, `AchievementsOverview`, `AchievementTrendsChart`, `AnnualReportsChart`, `DeptPerformanceRadar`, `UniversityHighlightsChart`, `PlacementStatsCard`, `PublicWebsite`) or `DataTable.tsx` (`0` consumers).

---

## 2. Actual CLI Validation Commands (`package.json` & `pnpm`)

| Check | Exact Project Command | Baseline Status (2026-12-04) | Gate Rule |
|---|---|---|---|
| **TypeScript Type-Check** | `npx tsc --noEmit` | **PASS (`exit 0`)** | Must pass `exit 0` after every phase |
| **Production Build (`pnpm`)** | `pnpm run build` | Defined (`vite build`) | Must pass `exit 0` at milestone phases (1, 3, 7, 8, 9, 11) |
| **Lint Script** | *(None defined in root `package.json`)* | Not configured | Explicitly report "no root lint script exists" — never fabricate |
| **Frontend Test Script** | *(None defined in root `package.json`)* | Not configured | Explicitly report "no root frontend test script exists" (`41` backend test files exist in `src/app/backend/tests/`) |
| **Git Baseline Comparison** | `git status --short` & `git diff` | Recorded above | Confirm only phase-authorized files changed relative to pre-existing baseline |
| **Visual Screenshot Diff** | Chrome capture vs pre-change baseline | Capture before each phase | Inspect `1440px`, `1280px`, `768px`, `390px` before-and-after screenshots |

---

## 3. Separated Permission & Access Verification Matrix (`6` Role States)

Test live across: `anonymous/public` | `admin` | `authority` | `hod` | `coordinator` | `faculty`.

### A. Current Observed Access Behavior (Baseline to Preserve)
- [ ] `anonymous/public` sees all **17** `PublicLayout` routes + `/login` cleanly; `/dashboard*` redirects to `/login`.
- [ ] `admin` / `system_admin` accesses all **42** dispatcher cases + `System Administration V2.0` (`system-admin`) + `user-roles` + `user-management` + metrics refresh controls.
- [ ] `authority` has read-only access across operational views (`hasPageAccess` universal view at `permissions.ts:228-231`); Add/Edit/Delete/Upload/Clear/System-Admin controls stay hidden.
- [ ] `hod` and `coordinator` retain dept-scoped (`useDataScope`) view/edit/delete/upload/approve + `canGenerateReports: true`.
- [ ] `faculty` retains own-draft Edit + Upload (`canUpload: true`), while Delete, Approve, Admin, and `canGenerateReports` (`false`) stay hidden/blocked.

### B. Known Pre-Existing Permission Discrepancies *(Observe Only — Do NOT Mark as Redesign Regressions & Do NOT Edit `permissions.ts`)*
- [ ] Record unchanged behavior on the `6` sidebar-listed routes absent from non-admin/non-authority `ROLE_PERMISSIONS` arrays (`periodicals`, `professional-developments`, `invited-talks`, `internal-research`, `placements`, `internships`), plus `patents` & `external-research` for `hod`/`coordinator`/`faculty`, and `course-files` in `authority.pages` array. Confirm any `"Unauthorized Module Access"` behavior matches pre-redesign baseline cleanly rather than new breakage.

### C. Expected Behavior for Unchanged Modules
- [ ] All modules untouched by a given phase keep exact pre-existing CRUD, route, and permission behavior.

### D. New Full-Page Report Builder Capabilities (`/dashboard/report-builder`) *(Route Access vs. Action Permissions)*
Verify all action capabilities against the actual existing implementation before Phase 9 without modifying `permissions.ts` or bypassing authentication, and test each permission separately:
- [ ] **Page Access:** `admin`, `authority`, `hod`, `coordinator` (`canGenerateReports: true`) can open `/dashboard/report-builder`; `faculty` (`canGenerateReports: false`) and `anonymous/public` remain strictly blocked.
- [ ] **Generation & Export (`PDF`, `DOCX / Word`, `PPTX`):** `admin`, `authority`, `hod`, `coordinator` can configure, refresh snapshot, preview, and export frozen snapshots cleanly (`faculty` blocked).
- [ ] **Approval & Publishing (`Draft` -> `Published`):**
  - [ ] `admin` retains existing approval and publishing capabilities.
  - [ ] `hod` and `coordinator` retain their existing verified report approval capabilities (`canApprove: true`).
  - [ ] `authority` has **no** approval or publishing permissions (`canApprove: false` — generation/export only).
  - [ ] `faculty` remains blocked from all Report Builder actions.

---

## 4. Complete Route Inventory Checklist

- [ ] **17 `PublicLayout` child routes (`App.tsx:309–369`):** `/` (`index`), `/home`, `/achievements`, `/research-innovation`, `/rankings`, `/ranking`, `/placements`, `/placements-internships`, `/internships`, `/alumni`, `/infrastructure`, `/international-interactions`, `/centre-excellence`, `/incubations`, `/industry-connects`, `/consultancy-projects`, `/explore/:section`.
- [ ] **Standalone routes:** `/login` (`?fresh=true` & `?demo=true` single-click login), `*` (`NotFoundPage`).
- [ ] **Authenticated Shell & Dispatcher (`42` case keys + `strategic-plan-*` + index + proposed Report Builder):**
  - [ ] `/dashboard`, `/dashboard/dashboard`
  - [ ] `/dashboard/achievements`, `/dashboard/awards`, `/dashboard/periodicals`
  - [ ] `/dashboard/faculty-details`, `/dashboard/professional-developments`, `/dashboard/invited-talks`, `/dashboard/e-contents`
  - [ ] `/dashboard/student-details`, `/dashboard/department-details`, `/dashboard/departmental-activities`, `/dashboard/course-files`
  - [ ] `/dashboard/research-metrics`, `/dashboard/publications`, `/dashboard/patents`, `/dashboard/research-innovation`, `/dashboard/copyrights`, `/dashboard/sponsored-research`, `/dashboard/external-research`, `/dashboard/internal-research`, `/dashboard/consultancy-projects`
  - [ ] `/dashboard/placements`, `/dashboard/internships`, `/dashboard/placements-internships`
  - [ ] `/dashboard/accreditation`, `/dashboard/naac-accreditation`, `/dashboard/nba-tracking`
  - [ ] `/dashboard/ranking`, `/dashboard/nirf-ranking`, `/dashboard/india-today-ranking`, `/dashboard/the-world-ranking`, `/dashboard/qs-india-ranking`
  - [ ] `/dashboard/centre-excellence`, `/dashboard/strategic-plan`, `/dashboard/strategic-plan/:deptId`, `/dashboard/incubations`, `/dashboard/industry-connects`, `/dashboard/international-interactions`, `/dashboard/infrastructure-facilities`, `/dashboard/event-logs`
  - [ ] `/dashboard/system-admin`, `/dashboard/user-roles`, `/dashboard/user-management`
  - [ ] Proposed Phase 9: `/dashboard/report-builder`
- [ ] **All `19` Legacy Top-Level Redirects (`App.tsx:389–407`):** Confirm redirect to `/dashboard/<path>`.

---

## 5. Shell, Sidebar & Hybrid Filter Persistence Checks

- [ ] `Sidebar` desktop default `256px`, drag (`224px`–`360px`), keyboard resize (`ArrowLeft`/`ArrowRight`/`Home`/`End`), double-click reset, `iqac-sidebar-width` storage (`useSidebarWidth.ts`).
- [ ] Mobile/tablet (`768px`, `390px`) drawer toggles cleanly via button and `Escape`; direct `Sidebar` page consumers (`9` pages) and `AppShell` (`34` pages) show no overlapping chrome.
- [ ] `SearchBar` keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`) & `NotificationDropdown` 30s polling/mark-read work without clipping.
- [ ] **`DashboardWorkspaceProvider` Context (React Context in-memory — NO `sessionStorage` initially):**
  - [ ] Remains mounted across `/dashboard` -> `/dashboard/report-builder` -> `/dashboard` and `/dashboard` -> `/dashboard/publications` -> `/dashboard` during current authenticated session.
  - [ ] **Management module isolation verified in code & browser:** `PublicationsPage`, `FacultyDetailsPage`, `StudentDetailsPage`, and other management modules do **not** import, read, or inherit `DashboardWorkspaceProvider` filters.
  - [ ] All 7 filters (`Campus`, `School`, `Department`, `Academic Years` [default 4 + All option], `Academic Level`, `Graduating Batch`, `Indexing Tier`), parent->child cascades, auto-apply simple vs explicit `Apply` multi-select, `All Filters` disclosure, active-scope summary, Reset, and per-tab local filter persistence work cleanly.

---

## 6. Eight Dashboard Tabs, Static Data, Integrations & Charts

- [ ] **Tab Nav:** All 8 tabs visible in exact order; `More`/overflow menu activates cleanly at narrow widths; `Executive Overview` is default.
- [ ] **1. Executive Overview:** 6 clickable KPIs, keyboard/touch/hover detail popovers without layout shift, 2 dual-axis charts, light-surface Hierarchy panel, 6 workspace cards, fixed `NAAC 3.74/A++`, `NIRF`, `Strategic Plan 2025–30`, `NAAC 7-Criteria` benchmarks clearly separated from live KPIs.
- [ ] **2. Explore Analytics + `IprDashboardSection`:** All 7 sub-tabs (`students`, `academics`, `faculty`, `staff`, `research`, `placements`, `achievements`) work.
  - [ ] **Integration-Pending Verification (vs API Errors):** `academics` renders **CoE API pending notice**; `staff` renders **HR ERP pending notice**. Distinguish these expected static notices cleanly from real HTTP 4xx/5xx API failures!
  - [ ] **IPR Section:** `Overview`/`Patents`/`Copyrights`, **independent `calendarYear`** (unaffected by AY), `attributionBasis` (`original`/`current`), `compareDepartments`, and drill-down modal (`/api/institutional-analytics/ipr`) work.
  - [ ] **Static-Data Clarity:** Any remaining static fallback slices (`lines 217–220`, `542–549`) are accurately noted and never falsely presented as newly fetched API metrics.
- [ ] **3. Diversity & Inclusion:** 3 population tabs (`students`, `faculty`, `staff`), **`< 5` demographic suppression policy** verified across bars, donuts, tooltips, and filter totals (zero hidden-count leakage).
- [ ] **4. Comparison Studio:** Dept chips + Select All + Reset + 5 modes (`Single Metric`, `Multi-Metric Matrix`, `Normalized per Faculty/SFR`, `Institutional Rankings`, `Target vs Actual`).
- [ ] **5. Analysis Builder:** 5-step builder + live preview + Save dialog. Confirm incomplete `Save Widget` (`console.log`) workflow stays accurately documented without fabricated persistence.
- [ ] **6. Metric & Formula Studio:** Distinct developer/editor UI, 9 tokens + `+ - * / ( )`, syntax/div-by-zero checks, built-in & user formulas, `POST /api/institutional-analytics/custom-metrics`.
- [ ] **7. My Dashboards:** 3 templates (`Executive Workspace`, `NAAC Criterion 3 Research Kit`, `Placement & Career Readiness`), widget removal, Add Custom Widget nav; zero drag-and-drop added.
- [ ] **8. Data Governance:** 4 compliance KPIs, module table (`Publications`, `Patents`, `Consultancy`, `Sponsored Grants`, `Placements`), Review deep links.

---

## 7. Academic & Research Modules, Bulk Uploads, Forms & Tables

### 7.1 `BulkUploadDialog` Across All `13` Consumers + Proprietary Flows
- [ ] Shared `BulkUploadDialog` verified in: `AchievementsPage`, `AwardsPage`, `ConsultancyProjectsPage`, `DepartmentalActivitiesPage`, `DepartmentDetailsPage`, `EContentsPage`, `FacultyDetailsPage`, `InvitedTalksPage`, `PeriodicalsPage`, `PlacementsInternshipsPage`, `ProfessionalDevelopmentsPage`, `PublicationsPage`, `StudentDetailsPage`.
- [ ] Proprietary `/bulk/preview`, `/bulk/import`, `/template` flows verified in `PatentsPage`, `CopyrightsPage`, `SponsoredResearchPage`, `InternalResearchPage`, plus `CitationsBulkUploadFlow` & Admin `PublicationMetricsRefreshModal` in `PublicationsPage`.
- [ ] Domain rules intact: Student Register Number + S&H 1st-yr admission + manual cohort upload; Publication `empid_faculty_name_publication.xlsx`/`citations.xlsx` + `doi` + ISSN-first quartiles; Consultancy comma-separated EmpIds & Start Date year; Sponsored 1st EmpId=PI / Co-Is & Sanction Year; `FDP`..`OTHERS` enums; `useExchangeRate` `BigInt` INR/USD math.

### 7.2 Virtualized Tables, Forms, Search, Pagination & States
- [ ] **Universal Table Presentation Rule:** Preserve the existing operations supported by each module (`UI_COMPONENT_MAP.md`). Apply consistent visual treatment using comfortable default density, optional compact mode where appropriate, sticky headers where appropriate, contained horizontal scrolling, existing search/filters/pagination where supported, and existing primary/secondary row actions. Do **not** expect or add unapproved search, filtering, sorting, pagination, CRUD, bulk operations, or column-management features, and never force pages to use `DataTable` (`0` consumers).
- [ ] `useTableVirtualization` smooth scrolling & aligned columns in `FacultyDetailsPage`, `StudentDetailsPage`, `PublicationsPage`, `PlacementsInternshipsPage`, `BulkUploadDialog`.
- [ ] Single-entry forms (dialogs for short forms; dedicated pages where suited; `DynamicFormFieldsRenderer` conditional/archived fields in `PlacementsInternshipsPage`; `CourseFilesPage` `FilterBar` + upload) validate and submit cleanly.
- [ ] Loading skeletons, empty states, and unexpected HTTP error banners render clearly.
- [ ] Quality & Admin modules (`DynamicParameterMaster` NAAC/NBA/AQAR, `RankingPage`, `StrategicPlanPage` -> `DepartmentTrackingPage`, `CentreExcellencePage`, 4 static ecosystem showcases, `SystemAdminPortal` 10 admin tabs + FX override + backups + audit logs) retain all workflows.

---

## 8. Institutional Report Builder (`/dashboard/report-builder`) & `ResearchReportGeneratorDialog`

- [ ] **Route Access Check:** Accessible to `admin`, `authority`, `hod`, `coordinator`; blocked for `faculty` and unauthenticated users (`permissions.ts` unmodified).
- [ ] Pre-seeds active Campus/School/Dept/AY from `DashboardWorkspaceProvider`.
- [ ] Dedicated full-page layout features full-width preview + collapsible configuration panel + light snapshot status bar.
- [ ] All 5 steps (`Type & Format`, `Scope & Faculty`, `Content & Sections` via `SectionAccordionList`, `Comparisons`, `Preview & Export`) work seamlessly.
- [ ] **Generation & Export Check:** Immutable timestamped snapshot ID, Data Quality & Reconciliation validation, `Refresh Data`, `Save Template`/history, currency snapshot, and **PDF**, **DOCX / Word**, and **PPTX** exports work cleanly from the same frozen snapshot for `admin`, `authority`, `hod`, and `coordinator`.
- [ ] **Approval & Publishing Check:** Existing approval/publishing actions (`Draft` -> `Published`) work strictly according to verified role permissions (`admin`, `hod`, `coordinator` per actual implementation; `authority` read/export only with NO approve/publish access).
- [ ] **`ResearchReportGeneratorDialog`:** Separate trigger in `ResearchPage` (`reportService`) renders preview and downloads cleanly without interference.

---

## 9. Responsive Viewports, Light-Theme Colours, A11y & Console Checks

Verify every phase screen at **`1440px`**, **`1280px`**, **`768px`**, and **`390px`**:
- [ ] Progressive `#2957A4` / `#D2AE6D` / `#201E1E` palette applied per current phase (no global search-and-replace); meaningful semantic status & multi-series chart colours preserved; `#D2AE6D` contrast-safe; unnecessary dark `bg-slate-900` panels removed; zero `bg-gradient-to-*`; no unintended changes on unrelated public pages.
- [ ] Zero page-wide horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`); tables scroll in own containers; dialogs/popovers unclipped within viewport.
- [ ] Accessible focus outlines, `<label>` associations, non-colour status indicators, keyboard/touch alternatives for all hover cards, `prefers-reduced-motion` respected.
- [ ] Chrome DevTools console shows **zero** uncaught JS errors or failed API requests (aside from expected CoE/HR ERP pending UI notices).
