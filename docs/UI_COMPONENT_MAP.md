# IQAC Platform — Complete Architecture & Component Map (Sections A–Q)

**Phase 0 Verified Inventory** | **Date:** 2026-12-04  
**Workspace:** `c:\mervin\Academics\christ\projects\IQAC\IQAC-Platform` (`main` @ `5493cc61`)  
**Policy:** Every route count, consumer count, file path, API endpoint, and permission rule below is reconciled directly against checked-out source files and current `git status`. Pre-existing uncommitted modifications remain untouched.

---

## Pre-Redesign Git Baseline (2026-12-04)

Before Phase 1 starts, the repository already contains uncommitted user/environment changes (`31` tracked diff entries + `19` pre-existing untracked items + `3` Phase 0 docs). **Never reset, stage, restore, clean, or overwrite this baseline, and never classify pre-existing edits as redesign regressions:**

- **Tracked Modified (`M` — 28 files):**
  - Rules/Skills (`3`): `.agents/rules/functional-preservation.md`, `.agents/skills/iqac-ui-modernization/SKILL.md`, `.agents/skills/iqac-visual-qa/SKILL.md`
  - Source TSX (`25`): `src/app/components/{AchievementFilters,AchievementTabs,AchievementsPage,AwardsPage,CopyrightsPage,DepartmentalActivitiesPage,EContentsPage,FacultyDetailsPage,Header,IncubationsPage,IndustryConnectsPage,InfrastructureFacilitiesPage,InternalResearchPage,InternationalInteractionsPage,PatentsPage,PublicWebsite,ResearchInnovationTooltip,RoleIndicator,SponsoredResearchPage,UserManagementPage}.tsx`, `src/app/components/dashboard/{AchievementTrendsChart,AnnualReportsChart,DeptPerformanceRadar,UniversityHighlightsChart}.tsx`, `src/app/components/layouts/PublicLayout.tsx`
- **Tracked Deleted (`D` — 3 files):** `.agents/rules/fronted-design-system.md`, `.agents/rules/performance-and-testing.md`, `src/styles/theme.css`
- **Pre-Existing Untracked (`??`):** `.agents/agents/`, `.agents/hooks.json`, `.agents/hooks/`, `.agents/mcp_config.json`, `.agents/rules/{01-project-protection,02-frontend-architecture,03-design-system,04-testing-and-verification,design-system,performance-testing}.md`, `.agents/skills/{iqac-ui-redesign,react-frontend-engineering,responsive-accessibility,visual-regression-testing}/`, `AGENTS.md`, `GEMINI.md`, `docs/design-reference/`, `src/app/utils/facultyNormalizers.ts`
- **Phase 0 Docs Added (`??`):** `docs/UI_COMPONENT_MAP.md`, `docs/UI_REDESIGN_PLAN.md`, `docs/UI_REGRESSION_CHECKLIST.md`

---

## Approved Architectural Decisions Governing This Map

1. **Decision 1 — Dashboard Data Gaps:** Use existing `analyticsData` and existing API response fields *only where those fields actually exist*. Explicitly separate **Live API data**, **Static/Reference data**, **Integration-pending notices**, and **Incomplete/Unavailable metrics**. Do not invent metrics, alter backend contracts, or claim `AnalysisBuilderView`'s `Save Widget` (`console.log`) persists data.
2. **Decision 2 — DashboardWorkspaceProvider Scope:** Implement session filter persistence using React Context (`DashboardWorkspaceProvider`) kept mounted at `DashboardLayout` (`src/app/components/layouts/DashboardLayout.tsx`) across all `/dashboard/*` route switches during the authenticated session. **Do not introduce `sessionStorage` initially.** Only `DashboardPage` and the dedicated Report Builder workspace may consume it; management modules (`PublicationsPage`, `FacultyDetailsPage`, `StudentDetailsPage`, etc.) must **never** import, consume, or inherit dashboard filters. Preserve independent per-tab local filters and independent IPR calendar-year filtering.
3. **Decision 3 — Report Builder Permissions & Route (`/dashboard/report-builder`):** Target a dedicated full-page workspace at `/dashboard/report-builder` *(currently absent in `App.tsx`, `permissions.ts`, and `Sidebar.tsx`)*. Preserve `permissions.ts` unchanged; do not pass an unguarded `'report-builder'` key blindly through `hasPageAccess()`, which blocks `hod`/`coordinator` roles despite `canGenerateReports: true`. Require implementation-level guard verification using existing `canGenerateReports` (`usePermissions` / `useCan`) prior to Phase 9, keeping `faculty` blocked (`canGenerateReports: false`).
4. **Decision 4 — Sidebar, `AppShell` & Progressive Colour Migration:** Preserve existing routing/layout architecture without forcing all pages into one rigid template. Document direct `Sidebar` consumers (10) separately from `AppShell` consumers (34). Phase 1 updates central design tokens and shared UI primitives only; hardcoded legacy hexes in module pages are updated progressively in their respective phases (**global search-and-replace is prohibited**). Plan CSS consolidation carefully before deleting any theme file, and never impose blanket edits on unrelated public pages outside agreed scope.

---

## A. Application Architecture & Provider Tree

| Layer | Source Path | Verified Implementation |
|---|---|---|
| **HTML Host** | `index.html` (`1–38`) | Mounts `#root`, loads Google Font `Inter` (`300–700`), sets `#f8fafc` base background & `<meta name="theme-color" content="#101f3b">`. |
| **React Entry** | `src/main.tsx` (`1–7`) | `createRoot(document.getElementById("root")!).render(<App />);`, imports `./styles/index.css`. |
| **CSS Entry** | `src/styles/index.css` (`1–5`) | `@import 'tailwindcss' source(none);`, `@source '../../**/*.{js,ts,jsx,tsx}';`, `tw-animate-css`, `./default_theme.css`, `./globals.css`. |
| **Scoped CSS** | `src/styles/login.css`, `src/styles/public-website.css` | Scoped under `.iq-login` and `.iq-site`; do not pollute authenticated screens. |
| **Root Provider Tree** | `src/app/App.tsx` (`1–430`) | `ErrorBoundary` -> `QueryClientProvider` (`config/queryClient.ts`) -> `BrowserRouter` (`react-router` `7.13.2`) -> `AuthProvider` (`contexts/AuthContext.tsx`) -> `SystemConfigProvider` (`contexts/SystemConfigContext.tsx`) -> `AppRoutes` (`Suspense`). *(Target Phase 3 mounts `DashboardWorkspaceProvider` at `DashboardLayout`, exposing state exclusively to `DashboardPage` and Report Builder.)* |
| **Build & Bundling** | `vite.config.ts` (`1–59`) | Vite `6.3.5`, `@tailwindcss/vite` `4.1.12`, `figmaAssetResolver`, alias `@` -> `./src/app`, `manualChunks` (`vendor-charts`, `vendor-radix`, `vendor-mui`, `vendor-icons`). |
| **Libraries (`package.json`)** | `package.json` (`1–105`) | React `18.3.1`, TypeScript `^6.0.3`, `pnpm` (`pnpm-lock.yaml`), `@tanstack/react-query` `^5.108.3`, `@tanstack/react-virtual` `^3.14.28`, `recharts` `2.15.2`, `lucide-react` `0.487.0`, `react-hook-form` `7.55.0` *(imported only in `ui/form.tsx`)*, `xlsx` `0.18.5`, `motion` `12.23.24`, Radix UI primitives. Legacy unused deps (`@mui/*`, `@emotion/*`, `react-dnd*`, `react-slick`, `react-responsive-masonry`) remain untouched. |

---

## B. Public & Authenticated Route Inventory (`src/app/App.tsx`)

- **Public Routes inside `PublicLayout` (`App.tsx:309–369` — `17` exact child routes):**
  `index` (`/`), `home`, `achievements`, `research-innovation`, `rankings`, `ranking`, `placements`, `placements-internships`, `internships`, `alumni`, `infrastructure`, `international-interactions`, `centre-excellence`, `incubations`, `industry-connects`, `consultancy-projects`, `explore/:section` (`ExploreRedirect`).
- **Standalone Routes:** `/login` (`LoginPage`), `*` (`components/routing/NotFoundPage.tsx`).
- **Authenticated Shell (`ProtectedRoute` -> `DashboardLayout`, `App.tsx:375–386`):**
  - `/dashboard` (index -> `DashboardIndexRoute` -> `DashboardPage`)
  - `/dashboard/strategic-plan/:deptId` (`StrategicPlanDepartmentRoute` -> `DepartmentTrackingPage`)
  - `/dashboard/:section` (`DashboardSectionDispatcher` via `RoleBasedRoute`)
- **42 Exact `case` Keys in `DashboardSectionDispatcher` (`App.tsx:167–250`):**
  `dashboard`, `faculty-details`, `professional-developments`, `invited-talks`, `periodicals`, `student-details`, `department-details`, `departmental-activities`, `achievements`, `awards`, `e-contents`, `course-files`, `ranking`, `nirf-ranking`, `india-today-ranking`, `the-world-ranking`, `qs-india-ranking`, `publications`, `patents`, `copyrights`, `research-metrics`, `research-innovation`, `sponsored-research`, `external-research`, `internal-research`, `consultancy-projects`, `incubations`, `industry-connects`, `international-interactions`, `centre-excellence`, `infrastructure-facilities`, `placements`, `internships`, `placements-internships`, `strategic-plan`, `accreditation`, `naac-accreditation`, `nba-tracking`, `event-logs`, `user-roles`, `user-management`, `system-admin` *(plus prefix check `strategic-plan-*` at `lines 157–164` and `default -> NotFoundPage`)*.
- **19 Legacy Top-Level `<Navigate replace />` Redirects (`App.tsx:389–407`):**
  `/faculty-details`, `/professional-developments`, `/invited-talks`, `/periodicals`, `/student-details`, `/department-details`, `/departmental-activities`, `/awards`, `/e-contents`, `/course-files`, `/publications`, `/patents`, `/copyrights`, `/sponsored-research`, `/strategic-plan`, `/accreditation`, `/user-roles`, `/user-management`, `/system-admin` -> `/dashboard/<path>`.

---

## C. Route-to-Page-to-Layout Mapping

| Route Pattern | Layout Parent | Page Component (`src/app/components/...`) | Mode / Notes |
|---|---|---|---|
| `/`, `/home` | `PublicLayout` (`PublicNavBar` + `PublicFooter`) | `PublicHomePage.tsx` | Scoped `.iq-site` portal |
| `/explore/:section` | `PublicLayout` | `ExploreRedirect` (`App.tsx`) | Explore redirect helper |
| `/achievements` | `PublicLayout` | `AchievementsPage.tsx` (`isPublicView`, `hideSidebar`) | Dual-mode public view |
| `/research-innovation` | `PublicLayout` | `ResearchInnovationPage.tsx` (`isPublicView`, `hideSidebar`) | Public analytics (`usePublicResearchAnalytics`) |
| `/rankings`, `/ranking` | `PublicLayout` | `RankingPage.tsx` (`isPublicView`, `hideSidebar`) | Dual-mode rankings |
| `/placements`, `/placements-internships`, `/internships`, `/alumni` | `PublicLayout` | `CareerOutcomesPage.tsx` (`page=...`, `isPublic`) | Multi-mode public outcomes |
| `/infrastructure`, `/international-interactions`, `/centre-excellence`, `/incubations`, `/industry-connects`, `/consultancy-projects` | `PublicLayout` | Respective module pages (`isPublicView`) | Public showcase / read-only |
| `/login` | Standalone | `LoginPage.tsx` + `LoginShowcase.tsx` | Scoped `.iq-login` UI |
| `/dashboard`, `/dashboard/dashboard` | `ProtectedRoute` -> `DashboardLayout` -> `AppShell` | `DashboardPage.tsx` | 8-tab Intelligence hub |
| `/dashboard/strategic-plan/:deptId` (or `strategic-plan-*`) | `ProtectedRoute` -> `DashboardLayout` -> `RoleBasedRoute` -> `AppShell` | `DepartmentTrackingPage.tsx` | Department milestone view |
| `/dashboard/:section` (all **42** `case` keys) | `ProtectedRoute` -> `DashboardLayout` -> `RoleBasedRoute` -> `AppShell` | Dispatched per Section B & Section K | Protected by `hasPageAccess` |
| `*` | Standalone | `routing/NotFoundPage.tsx` | 404 fallback |
| *(Proposed Phase 9)* `/dashboard/report-builder` | `ProtectedRoute` -> `DashboardLayout` -> Capability Guard (`canGenerateReports`) -> `AppShell` | Full-page Institutional Report Builder workspace | **Verified absent today in `App.tsx`, `permissions.ts`, `Sidebar.tsx`; requires Phase 9 guard verification** |

---

## D. Role & Permission Mapping (`src/app/config/permissions.ts`)

`RoleBasedRoute` (`components/routing/RoleBasedRoute.tsx`, protected) calls `hasPageAccess(user.role, pageId, isSystemAdmin)`:
- `admin`, `system_admin`, `iqac_admin` -> normalized to `'admin'`; **universal operational access** (`lines 228–231`) + exclusive `system-admin` access (`lines 211–213`); `canGenerateReports: true`.
- `authority` -> **universal view access** (`lines 228–231`), `canGenerateReports: true`; edit/delete/upload/approve/manage/settings = `false`.
- `hod`, `coordinator` -> `canEdit`, `canDelete`, `canUpload`, `canApprove`, `canGenerateReports` = `true`; `canViewAllDepartments`, `canManageUsers`, `canAccessSettings` = `false`; page access strictly checked via `ROLE_PERMISSIONS[role].pages.includes(page)`.
- `faculty` -> `canEdit` *(own draft/reopened)* & `canUpload` = `true`; `canDelete`/`canApprove`/`canManageUsers`/`canGenerateReports`/`canViewAllDepartments` = `false`; strictly checked via `ROLE_PERMISSIONS.faculty.pages`.
- **Hooks (`src/app/hooks/`):** `usePermissions.ts` (exposes `canAccessPage`, `canPerform`, `canGenerateReports`, etc. via `hasFeatureAccess`), `useCan.ts` (`effectivePermissions` overrides + feature mapping, with `'export'` mapped to `canGenerateReports`), `useDataScope.ts` (`isUniversityScope`, `allowedDepartments`, `enforceScopeFilter`), `SystemConfigContext.tsx` (`isModuleEnabled`, `hasModulePermission`).

### Proposed `/dashboard/report-builder` Route Access vs. Action Permissions *(Verification Required Before Phase 9)*
- Passing `'report-builder'` verbatim through `RoleBasedRoute pageId="report-builder"` would fail for `hod` and `coordinator` because `'report-builder'` is absent from `ROLE_PERMISSIONS.hod.pages` and `ROLE_PERMISSIONS.coordinator.pages`, even though both have `canGenerateReports: true` (`usePermissions` / `hasFeatureAccess`), and `permissions.ts` must remain **unmodified**.
- **Route Access vs. Action Capabilities Distinction:** Route entry and in-builder actions (`Generate/Export` vs `Approve/Publish`) are governed separately via existing capability flags (`canGenerateReports` and `canApprove` in `permissions.ts`, `usePermissions`, `useCan`):
  - **Admin (`admin`, `system_admin`, `iqac_admin`):** Existing full report capabilities (route access, generate/export, approve/publish).
  - **Authority (`authority`):** Route access and report generation/export (`canGenerateReports: true`); **no approval or publishing permissions** (`canApprove: false`).
  - **HoD (`hod`):** Existing report (`canGenerateReports: true`) and approval permissions (`canApprove: true`) per actual implementation.
  - **Coordinator (`coordinator`):** Existing report (`canGenerateReports: true`) and approval permissions (`canApprove: true`) per actual implementation.
  - **Faculty (`faculty`):** **Blocked** from Report Builder (`canGenerateReports: false`, `canApprove: false`).
- **Required Pre-Phase-9 Verification:** Inspect `RoleBasedRoute.tsx`, `usePermissions.ts`, `useCan.ts`, and `InstitutionalReportGeneratorDialog.tsx` action controls prior to Phase 9 to wire `/dashboard/report-builder` inside `ProtectedRoute` + `DashboardLayout` using existing capability checks without modifying `permissions.ts` or bypassing authentication.

---

## E. Sidebar Navigation Mapping (`src/app/components/Sidebar.tsx`, lines `63–180`)

- **Overview:** `Dashboard` (`dashboard`)
- **Achievements:** `Awards` (`awards`), `Periodicals` (`periodicals`)
- **Academics:**
  - `Faculty Management`: `Faculty Details` (`faculty-details`), `Professional Developments` (`professional-developments`), `Invited Talks` (`invited-talks`), `E-Contents` (`e-contents`)
  - `Student Details` (`student-details`), `Department Details` (`department-details`), `Departmental Activities` (`departmental-activities`)
  - `Research & Innovation`: `Research Metrics Grid` (`research-metrics`), `Consultancy Projects` (`consultancy-projects`), `Publications` (`publications`), `Sponsored Research` -> [`External Research` (`sponsored-research`), `Internal Research` (`internal-research`)], `IPRs` -> [`Patents` (`research-innovation`), `Copyrights` (`copyrights`)]
  - `Placements & Internships`: [`Placements` (`placements`), `Internships` (`internships`)]
- **Quality & Accreditation:** `Accreditation` -> [`NAAC Accreditation` (`naac-accreditation`), `NBA Tracking` (`nba-tracking`)], `Rankings` -> [`NIRF Ranking` (`nirf-ranking`), `India Today MDRA` (`india-today-ranking`), `THE World Ranking` (`the-world-ranking`), `QS India Rank` (`qs-india-ranking`)], `Centre of Excellence` (`centre-excellence`), `Strategic Plan` (`strategic-plan`)
- **Admin Bottom Section (`isSystemAdmin`):** `System Administration V2.0` (`system-admin`), `User Roles & Permissions` (`user-roles`), `User Management` (`user-management`).
- **Footer Controls:** `NotificationDropdown`, Home (`dashboard`), Settings (`system-admin`), Logout.
- **Dispatched Routes Absent From Sidebar Tree (via SearchBar, Cards, or Direct URL):** `achievements`, `course-files`, `patents`, `external-research`, `incubations`, `industry-connects`, `international-interactions`, `infrastructure-facilities`, `placements-internships`, `accreditation`, `ranking`, `event-logs` (`PlaceholderPage`).

---

## F. Shared Component Registry

1. **Design-System Barrel (`src/app/components/design-system/index.ts`):** `AppShell`, `PageHeader`, `StatCard`, `StatusBadge`, `FilterToolbar`, `DataTable`, `VirtualizedTableBody`, `DetailDrawer`, `ConfirmDialog`, `SectionCard`, `FormField`/`FormInput`/`FormSelect`/`FormTextarea`/`FormModal`.
2. **Navigation & Chrome:** `Sidebar.tsx`, `SearchBar.tsx`, `NotificationDropdown.tsx`, `PublicNavBar.tsx`, `PublicFooter.tsx`, `FilterBar.tsx` *(legacy)*, `DynamicFormFieldsRenderer.tsx`.
3. **Operational Dialogs & Analytical Workspaces:** `BulkUploadDialog.tsx` (`5,783` lines), `CitationsBulkUploadFlow.tsx`, `PublicationMetricsRefreshModal.tsx`, `ClearModuleDataDialog.tsx`, `ExchangeRateConfigDialog.tsx`, `InstitutionalReportGeneratorDialog.tsx` (`2,295` lines) + `SectionAccordionList.tsx` (`679` lines), `ResearchReportGeneratorDialog.tsx` (`1,226` lines), `UniversalFilterBar.tsx`, `IprDashboardSection.tsx`.
4. **UI Primitives (`src/app/components/ui/`):** 46 Radix/shadcn primitives (`button`, `badge`, `tabs`, `input`, `select`, `dialog`, `popover`, `table`, `chart`, etc.).

---

## G. Component Consumer Counts & Exact Consumers *(Verified Outside `design-system/`)*

- **`AppShell` (34 page consumers):** `AchievementsPage`, `AwardsPage`, `CareerOutcomesPage`, `CentreExcellencePage`, `ConsultancyProjectsPage`, `CopyrightsPage`, `CourseFilesPage`, `DashboardPage`, `DepartmentalActivitiesPage`, `DepartmentDetailsPage`, `DepartmentTrackingPage`, `DynamicParameterMaster`, `EContentsPage`, `FacultyDetailsPage`, `IncubationsPage`, `IndustryConnectsPage`, `InfrastructureFacilitiesPage`, `InternalResearchPage`, `InternationalInteractionsPage`, `InvitedTalksPage`, `PatentsPage`, `PeriodicalsPage`, `PlaceholderPage`, `PlacementsInternshipsPage`, `ProfessionalDevelopmentsPage`, `PublicationsPage`, `RankingPage`, `ResearchPage`, `SponsoredResearchPage`, `StrategicPlanPage`, `StudentDetailsPage`, `SystemAdminPortal`, `UserManagementPage`, `UserRolesPage`.
- **Direct `Sidebar` Consumers (10 files total):** `design-system/AppShell.tsx` + **9 page/legacy files** (`ConsultancyProjectsPage`, `DepartmentDetailsPage`, `DynamicParameterMaster`, `PlacementsInternshipsPage`, `PublicationsPage`, `ResearchPage`, `StrategicPlanPage`, `UserRolesPage`, `GenericPage`).

| Shared Component | Exact Consumer Count | Verified Exact Consumer List |
|---|---|---|
| `StatCard` | **34** | **28** module pages (`AchievementsPage`, `AwardsPage`, `CareerOutcomesPage`, `ConsultancyProjectsPage`, `CopyrightsPage`, `DepartmentalActivitiesPage`, `DepartmentDetailsPage`, `DynamicParameterMaster`, `EContentsPage`, `FacultyDetailsPage`, `IncubationsPage`, `IndustryConnectsPage`, `InfrastructureFacilitiesPage`, `InternalResearchPage`, `InternationalInteractionsPage`, `InvitedTalksPage`, `PatentsPage`, `PeriodicalsPage`, `PlacementsInternshipsPage`, `ProfessionalDevelopmentsPage`, `PublicationsPage`, `RankingPage`, `ResearchPage`, `SponsoredResearchPage`, `StrategicPlanPage`, `StudentDetailsPage`, `UserManagementPage`, `UserRolesPage`) + **1** admin tab (`admin/AdminOverviewTab`) + **4** analytics views (`analytics/DataQualityGovernanceView`, `analytics/DiversityAnalyticsView`, `analytics/ExecutiveOverviewView`, `analytics/ExploreAnalyticsView`) + **1** IPR widget (`dashboard/IprDashboardSection`). *(28 + 1 + 4 + 1 = 34)* |
| `PageHeader` | **31** | `AchievementsPage`, `AwardsPage`, `CareerOutcomesPage`, `ConsultancyProjectsPage`, `CopyrightsPage`, `DashboardPage`, `DepartmentalActivitiesPage`, `DepartmentDetailsPage`, `DynamicParameterMaster`, `EContentsPage`, `FacultyDetailsPage`, `IncubationsPage`, `IndustryConnectsPage`, `InfrastructureFacilitiesPage`, `InternalResearchPage`, `InternationalInteractionsPage`, `InvitedTalksPage`, `PatentsPage`, `PeriodicalsPage`, `PlacementsInternshipsPage`, `ProfessionalDevelopmentsPage`, `PublicationsPage`, `PublicReportView`, `RankingPage`, `ResearchPage`, `SponsoredResearchPage`, `StrategicPlanPage`, `StudentDetailsPage`, `SystemAdminPortal`, `UserManagementPage`, `UserRolesPage`. |
| `StatusBadge` | **5** | `AchievementsPage`, `DepartmentalActivitiesPage`, `FacultyDetailsPage`, `RankingPage`, `StudentDetailsPage`. |
| `FilterToolbar` | **2** | `FacultyDetailsPage`, `StudentDetailsPage` (`CourseFilesPage` uses legacy `FilterBar`). |
| `FormModal` / `ConfirmDialog` / `SectionCard` | **2** | `FacultyDetailsPage`, `StudentDetailsPage` (`FormField` also exists separately in `ui/form.tsx`). |
| `DetailDrawer` | **1** | `StudentDetailsPage`. |
| `DataTable` | **0** | **Unused (`0` active consumers). Do not prescribe migrating all modules to `DataTable`.** |
| `useTableVirtualization` | **7** | `BulkUploadDialog`, `DataTable`, `FacultyDetailsPage`, `PlacementsInternshipsPage`, `PublicationsPage`, `StudentDetailsPage`, `VirtualizedTableBody`. |
| `BulkUploadDialog` | **13** | `AchievementsPage`, `AwardsPage`, `ConsultancyProjectsPage`, `DepartmentalActivitiesPage`, `DepartmentDetailsPage`, `EContentsPage`, `FacultyDetailsPage`, `InvitedTalksPage`, `PeriodicalsPage`, `PlacementsInternshipsPage`, `ProfessionalDevelopmentsPage`, `PublicationsPage`, `StudentDetailsPage`. |
| `DynamicFormFieldsRenderer` | **1** | `PlacementsInternshipsPage`. |
| **Unused Legacy UI Components** | **0** | **13 files** (`StatsCards`, `GenericPage`, `Header`, `NAACAccreditation`, `PhDThesisStatus`, `DashboardHeader`, `AchievementsOverview`, `AchievementTrendsChart`, `AnnualReportsChart`, `DeptPerformanceRadar`, `UniversityHighlightsChart`, `PlacementStatsCard`, `PublicWebsite`). **Keep intact — do not delete.** |

---

## H. `DashboardPage` & All Eight Dashboard Tabs

Parent [DashboardPage.tsx](file:///c:/mervin/Academics/christ/projects/IQAC/IQAC-Platform/src/app/components/DashboardPage.tsx) (`1–612`) defaults `activeTab` to `'overview'`, renders `AppShell` -> `PageHeader` -> `UniversalFilterBar` -> `MAIN_TABS` -> Active View + `InstitutionalReportGeneratorDialog`.

1. **Executive Overview (`analytics/ExecutiveOverviewView.tsx`):** 6 clickable `StatCard`s (KPI navigation), 2 dual-axis `BarChart`s, dark `bg-slate-900` Institutional Hierarchy container (`lines 274–311`), 6 workspace cards, fixed NAAC (`3.74`/`A++`) & NIRF benchmark cards + 7-Criteria `BarChart`.
2. **Explore Analytics (`analytics/ExploreAnalyticsView.tsx` + `dashboard/IprDashboardSection.tsx`):** 7 sub-tabs (`students`, `academics`, `faculty` + Dept Ratios table, `staff`, `research` + `IprDashboardSection`, `placements`, `achievements`). Includes CoE pending notice, HR ERP pending notice, and full `IprDashboardSection` controls.
3. **Diversity & Inclusion (`analytics/DiversityAnalyticsView.tsx`):** 3 population tabs (`students`, `faculty`, `staff`), gender/domicile/international KPIs & charts, mandatory `< 5` demographic suppression banner and redaction policy.
4. **Comparison Studio (`analytics/ComparisonStudioView.tsx`):** Dept inclusion chips + Select All / Reset + 5 comparison modes (`Single Metric`, `Multi-Metric Matrix`, `Normalized per Faculty/SFR`, `Institutional Rankings`, `Target vs Actual` Cycle 4 benchmarks).
5. **Analysis Builder (`analytics/AnalysisBuilderView.tsx`):** 5-step visual designer (7 domains, Metric, Group-by, Bar/Line/Area/Donut/Table, Theme & title) + live preview + Save dialog.
6. **Metric & Formula Studio (`analytics/MetricFormulaStudioView.tsx`):** Developer/editor UI with metric metadata inputs, expression editor, 9 system tokens (`total_publications`..`patents_granted`), `+ - * / ( )`, syntax/div-by-zero checks, built-in & user lists, and `POST /api/institutional-analytics/custom-metrics`.
7. **My Dashboards (`analytics/MyDashboardsView.tsx`):** 3 board templates (`Executive Workspace`, `NAAC Criterion 3 Research Kit`, `Placement & Career Readiness`), local widgets, `handleRemoveWidget`, `Add Custom Widget` nav (no drag-and-drop).
8. **Data Governance (`analytics/DataQualityGovernanceView.tsx`):** 4 verification KPIs & module compliance table (`Publications`, `Patents`, `Consultancy`, `Sponsored Grants`, `Placements`) with Review deep links.

---

## I. Dashboard Analytics Data Sources & Current Static-Data Gaps

| Component / Tab | Live Data Source | Static / Fixed / Hardcoded Data | Integration-Pending / Incomplete Workflows |
|---|---|---|---|
| `ExecutiveOverviewView` | `/api/institutional-analytics/dashboard` + `useDashboardData` (5 `/stats` endpoints + hierarchy counts) | Fixed benchmarks: NAAC `3.74`/`A++`, NIRF ranks, Strategic Plan `2025–30`, NAAC 7-Criteria targets *(reference only — keep clearly labeled)* | Prev-period hover comparison unavailable in current API *(do not fabricate)* |
| `ExploreAnalyticsView` | `analyticsData` per domain + `IprDashboardSection` (`/api/institutional-analytics/ipr`) | **Hardcoded fallback slices at `lines 217–220` & `542–549`** mixed with live `d.*` fields *(replace only where verified API fields already exist)* | **CoE API pending** (`academics` CGPA/marks); **HR ERP pending** (`staff`) |
| `DiversityAnalyticsView` | Receives `analyticsData`, **currently unused** | Hardcoded `studentStatesData`, `facultyStatesData`, gender arrays | Staff tab subject to HR ERP pending notice; `< 5` suppression mandatory |
| `ComparisonStudioView` | Props: `{ departments, academicYears, tooltipComponent }` — **no `analyticsData` prop** | Hardcoded `baseDeptData` (`63–70`) & `targetVsActualData` (`117–125`) | Only bind existing `analyticsData` department/summary fields where available; keep Cycle 4 targets static |
| `AnalysisBuilderView` | Live `metricCatalog` where supplied | Static `previewData` (`lines 126–150`) | **Incomplete Save Widget:** `DashboardPage.tsx:572-574` calls `console.log('Saved custom widget:', widget)` — record as incomplete; do not add backend persistence |
| `MetricFormulaStudioView` | `POST /api/institutional-analytics/custom-metrics` + user/system metric lists | Built-in `defaultSystemMetrics` | Functional validation (`Function()` after allowlist) & save contract |
| `MyDashboardsView` | Local widget state only | 3 static `TEMPLATES` (`exec`, `naac`, `placements`) | Unused `isNewDashboardOpen` state (`line 175`); disconnected from Tab 5 Save Widget |
| `DataQualityGovernanceView` | Props: `{ onNavigate }` — **no `analyticsData` / filter props** | Hardcoded KPIs (`99.7%`, `94.2%`, `6`, `98.8%`) & `moduleCompliance` (`lines 22–73`) | Use live counts only where existing API payloads return them; otherwise label baseline accurately |

---

## J. Global & Local Filter Data Flow

- **7 Global Filters (`UniversalFilterBar.tsx`, `1–338`):** `Campus`, `School`, `Department`, `Academic Years` (multi-select), `Academic Level`, `Graduating Batch`, `Indexing Tier`. Currently renders flat (`lg:grid-cols-7`), auto-applies immediately on click, lacks an expandable `All Filters` area, and lacks explicit `Apply` on complex multi-select popovers.
- **Current Persistence Bug:** `DashboardPage.tsx:269-277` keeps `filters` in local `useState`, causing full reset whenever navigating away from `/dashboard`.
- **Target Scope (`DashboardWorkspaceProvider`, Decision 2):** React Context mounted in `DashboardLayout` (`src/app/components/layouts/DashboardLayout.tsx`) preserving in-memory session state across `/dashboard/*` navigation (**no `sessionStorage` initially**). Holds global filters + per-tab local filter state. **Strictly limited to `DashboardPage` and `/dashboard/report-builder`** — management modules must never read or inherit dashboard filters.
- **IPR Filter Independence:** `IprDashboardSection` preserves its independent `calendarYear` and `attributionBasis` (`original`/`current`), unaffected by global `Academic Years`.

---

## K. Academic & Research Management Modules Map

| Module | Page (`src/app/components/...`) | Key Child / Shared Components | Backend API / Hooks | Filters, Table & Protected Domain Rules |
|---|---|---|---|---|
| `Achievements` | `AchievementsPage.tsx` | `AchievementFilters`, `AchievementTabs`, `AchievementGrid`, `AchievementDialog`, `EditRequestDialog`, `AddProjectButton`, `BulkUploadDialog`, `StatusBadge` | `/api/achievements*`, `usePublicOverview` | Category tabs, card grid, edit-request flow, bulk import |
| `Awards` | `AwardsPage.tsx` | `ClearModuleDataDialog`, `BulkUploadDialog` | `/api/awards{/stats,/agency-types,/faculty-search,/clear-all}`, `useAcademicHierarchy` | HTMLTable, search/dept/year/agency filters, faculty search |
| `Periodicals` | `PeriodicalsPage.tsx` | `ClearModuleDataDialog`, `BulkUploadDialog` | `/api/periodicals{/stats,/clear-all}`, `useAcademicHierarchy` | HTMLTable, bulk import, clear-all |
| `Faculty Details` | `FacultyDetailsPage.tsx` (`2,705` lines) | `BulkUploadDialog`, `FilterToolbar`, `FormModal`, `ConfirmDialog`, `SectionCard`, `StatusBadge` | `/api/faculty*`, `useAcademicHierarchy`, `useTableVirtualization`, `facultyNormalizers`, `spreadsheetSanitizer` | Virtualized table, deduplication, cell sanitization |
| `Prof. Developments` & `Invited Talks` | `ProfessionalDevelopmentsPage.tsx`, `InvitedTalksPage.tsx` | `ClearModuleDataDialog`, `BulkUploadDialog` | `/api/professional-developments*`, `/api/invited-talks*` | HTMLTable; preserve `Program Type` enums (`FDP`, `QIP`, `WORKSHOP`, `SEMINAR`, `RESEARCH_COLLOQIUM`, `OTHERS`) |
| `E-Contents` | `EContentsPage.tsx` | `ClearModuleDataDialog`, `BulkUploadDialog` | `/api/e-contents{/stats,/dropdown-options,/clear-all}`, `/api/awards/faculty-search` | Popover/Select filters, dynamic options, HTMLTable |
| `Student Details` | `StudentDetailsPage.tsx` | `BulkUploadDialog`, `FilterToolbar`, `DetailDrawer`, `ConfirmDialog`, `FormModal`, `SectionCard`, `StatusBadge` | `/api/students*`, `useAcademicHierarchy`, `useTableVirtualization`, `spreadsheetSanitizer` | Virtualized table, Register Number ID, 1st-yr UG S&H admission rule, manual cohort upload, gender hover counts |
| `Department Details` & `Activities` | `DepartmentDetailsPage.tsx`, `DepartmentalActivitiesPage.tsx` | `BulkUploadDialog`, `StatusBadge` *(plus direct `Sidebar` import in `DepartmentDetailsPage`)* | `/api/departments*`, `/api/departmental-activities*`, `facultyNormalizers` | HTMLTable; Dept edit modal; Activities bulk import |
| `Course Files` | `CourseFilesPage.tsx` | `FilterBar` *(legacy)*, `DocumentTabs`, `DocumentGrid`, `UploadButton` | `/api/documents*` | Legacy filter bar, category tabs, document grid/upload |
| `Research Metrics Grid` | `ResearchPage.tsx` (`1,838` lines) | Wraps 6 research tabs + `ResearchReportGeneratorDialog` + direct `Sidebar` | `/api/research-metrics{/bulk,/clear-all}`, `useExchangeRate`, `useAcademicHierarchy` | Inline grid (`dept`/`monthly`), Excel upload, report dialog |
| `Publications` | `PublicationsPage.tsx` (`4,155` lines) | `BulkUploadDialog`, `CitationsBulkUploadFlow`, `PublicationMetricsRefreshModal`, `Sidebar`, `Recharts` | `/api/publications{/bulk,/clear-all,/journal-sources/refresh-all,/metrics-refresh/active}`, `useTableVirtualization`, `SystemConfigContext` | Virtualized table, `empid_faculty_name_publication.xlsx`/`citations.xlsx` conventions, `doi`, ISSN-first quartile logic, Admin metrics refresh polling |
| `Patents` & `Copyrights` | `PatentsPage.tsx`, `CopyrightsPage.tsx` | `ExchangeRateConfigDialog` (`Patents`) | `/api/patents{/bulk/preview,/bulk/import,/template,/clear-all,/faculty-search}`, `/api/copyrights{/bulk/*,/template,/proofs/file/*}` | HTMLTable, proprietary `/bulk/preview` & `/template`, copyright proof files |
| `Sponsored` & `Internal Research` | `SponsoredResearchPage.tsx`, `InternalResearchPage.tsx` | `ExchangeRateConfigDialog` (`Sponsored`) | `/api/sponsored-projects*`, `/api/internal-research{/seed-money-schemes,*}`, `projectDurationHelper` | Proprietary `/bulk/preview`, 1st EmpId=PI / Co-Is, Year from Sanction Year |
| `Consultancy Projects` | `ConsultancyProjectsPage.tsx` | `ExchangeRateConfigDialog`, `BulkUploadDialog`, `Sidebar` | `/api/consultancy-projects{/public,/faculty-search,/clear-all}`, `useExchangeRate`, `projectDurationHelper` | Comma-separated EmpIds, Year from Start Date, INR/USD dual math |
| `Placements & Internships` | `PlacementsInternshipsPage.tsx` (`2,702` lines) | `BulkUploadDialog`, `DynamicFormFieldsRenderer`, `Sidebar` | `/api/placements*`, `/api/students/lookup/*`, `useTableVirtualization`, `SystemConfigContext` | Virtualized table, Dept/Batch popovers, student lookup, custom fields, KPI popovers |
| `NAAC/NBA`, `Rankings`, `Strategic Plan`, `CoE` | `DynamicParameterMaster.tsx` (`1,037`), `RankingPage.tsx`, `StrategicPlanPage.tsx`, `DepartmentTrackingPage.tsx`, `CentreExcellencePage.tsx` | `Sidebar` (`DynamicParameterMaster`, `StrategicPlanPage`) | Static `NAAC/NBA_STATIC_PARAMETERS` & tracker; `usePublicOverview` (`Ranking`); `/api/strategic-plans*` | Route sync (`naac-accreditation` <-> `nba-tracking`, `strategic-plan/:deptId`) |
| `Ecosystem Showcases` | `IncubationsPage`, `IndustryConnectsPage`, `InternationalInteractionsPage`, `InfrastructureFacilitiesPage` | — | Static component data | Dual `isPublicView` cards + search filters |
| `Administration` | `SystemAdminPortal.tsx` + 10 `admin/Admin*.tsx`, `UserRolesPage`, `UserManagementPage` | `Sidebar` (`UserRolesPage`) | `/api/admin/*`, `/api/users*`, `ROLE_PERMISSIONS` | 10-tab governance, Form Builder, FX rate override, backups, audit logs |

---

## L. Upload & Single-Entry Workflows

1. **Shared `BulkUploadDialog.tsx` (`5,783` lines, `13` consumers):** RFC-4180 CSV/XLSX parser, `validateBulkFilename` & EmpID filename extraction, AY/department normalization, folder upload & proof matching, `useTableVirtualization` preview, error/duplicate reporting, and batch commits.
2. **Proprietary Module Bulk Flows:** `PatentsPage`, `CopyrightsPage`, `SponsoredResearchPage`, `InternalResearchPage` manage independent `/bulk/preview`, `/bulk/import`, and `/template` endpoints outside `BulkUploadDialog`; `PublicationsPage` also uses `CitationsBulkUploadFlow` + `PublicationMetricsRefreshModal`.
3. **Single-Entry Forms:** `FacultyDetailsPage` & `StudentDetailsPage` use `FormModal`/`FormPrimitives`; `PlacementsInternshipsPage` uses `DynamicFormFieldsRenderer`; remaining modules use controlled Radix `Dialog` forms (`react-hook-form` unused across feature pages).

---

## M. Institutional & Research Report Generation Architecture

- **`InstitutionalReportGeneratorDialog.tsx` (`2,295` lines) + `SectionAccordionList.tsx` (`679` lines) + `reportFieldCatalog.ts` (`403` lines):** Triggered from `DashboardPage` with pre-seeded Campus/School/Dept/AY scope; 5 steps (`type_format`, `scope_faculty`, `content`, `comparisons`, `preview`); hits `/api/institutional-analytics/{report-config,faculty-directory,builder-preview,report-builder/refresh,saved-configs,history,builder-export}`; manages snapshot IDs, data freshness bar, Data Quality & Reconciliation validation, `Draft`->`Published` approvals, Save Template, and **PDF / DOCX / PPTX** exports off the same frozen snapshot.
- **`ResearchReportGeneratorDialog.tsx` (`1,226` lines) + `services/reportService.ts`:** Independent research/IPR/grants/consultancy period preview and `/api/research-reports/generate/:type` downloads triggered from `ResearchPage`. Remains separate and unchanged.

---

## N. Theme Files, CSS Imports, Design-Token Locations & Migration Policy

- **Imports (`src/styles/index.css`):** Tailwind v4 -> `tw-animate-css` -> `./default_theme.css` -> `./globals.css`. (`src/styles/theme.css` is deleted in git status.)
- **Scoped Portals:** `src/styles/login.css` (`.iq-login`), `src/styles/public-website.css` (`.iq-site`).
- **Cascade & Consolidation Policy (Decision 4):** Both `default_theme.css` (`1–139`) and `globals.css` (`1–225`) duplicate `:root`, `.dark`, and `@theme inline` blocks with `#2855B9`/`#1C355B`/`#172B4D`/`#E8C84A`. Carefully audit all consumers before consolidating or removing any theme CSS file.
- **Colour Audit (`src/app`, `src/styles`, `index.html`):** Target `#2957A4` / `#D2AE6D` / `#201E1E` = `0` occurrences; legacy hardcoded `#2855B9` (`511`), `#2f4692` (`81`), `#1C355B` (`42`), `bg-blue-600` (`37`), `bg-slate-900` (`16`), `#0B132B` (`12`), `bg-gradient-to-` (`5`).
- **Progressive Migration Policy (Correction 8):** Phase 1 updates central design tokens and shared primitives only; hardcoded legacy colours inside module components are migrated progressively in their assigned phases (**global search-and-replace is prohibited**). Preserve semantic/status/chart differentiation, maintain Gold (`#D2AE6D`) contrast compliance, replace unnecessary `bg-slate-900` dark blocks with light-theme cards, and avoid blanket edits to unrelated public pages outside approved scope.

---

## O. API Hooks & Business-Logic Boundaries

- **Pure Logic Layer (Completely Protected):** `services/*.ts`, `contexts/{AuthContext,SystemConfigContext}.tsx`, `hooks/{useAcademicHierarchy,useCan,useDataScope,usePermissions,useExchangeRate,useDashboardData,useTableVirtualization,usePublicOverview,usePublicResearchAnalytics}.ts`, `hooks/queries/*.ts`, `utils/*.ts`, `report-builder/reportFieldCatalog.ts`.
- **Co-Located Hazard:** `BulkUploadDialog` (`5,783`), `PublicationsPage` (`4,155`), `FacultyDetailsPage` (`2,705`), `PlacementsInternshipsPage` (`2,702`), `InstitutionalReportGeneratorDialog` (`2,295`), `ResearchPage` (`1,838`), and `DynamicParameterMaster` (`1,037`) mix data fetching/calculations with JSX. Only wrap/style JSX without altering logic or payloads.

---

## P. Protected Files vs. Approved Presentation-Only Scope

### 1. Completely Protected Files *(Zero Modifications Permitted)*
- **Backend & Database:** `src/app/backend/**` (all server routes, controllers, models, migrations, SQL, scripts, tests, `.env*`, `package.json`, `server.js`)
- **Build, Package & Deployment Config:** `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `tsconfig*.json`, `.env*`
- **Auth, Config & RBAC:** `src/app/contexts/AuthContext.tsx`, `src/app/contexts/SystemConfigContext.tsx`, `src/app/config/permissions.ts`, `src/app/config/queryClient.ts`, `src/app/components/routing/ProtectedRoute.tsx`, `src/app/components/routing/RoleBasedRoute.tsx` *(authorization logic, permission checks & fallback — any future visual change requires separate explicit authorization + regression proof)*
- **Services, Hooks, Utils, Types & Catalogs:** `src/app/services/*.ts`, `src/app/hooks/*.ts`, `src/app/hooks/queries/*.ts`, `src/app/utils/*.ts`, `src/app/report-builder/reportFieldCatalog.ts`, `src/app/types/*.ts`
- **Unused Legacy Components:** 13 unused components listed in Section G *(preserve intact — do not delete)*
- **Pre-Existing Uncommitted Diff:** All tracked edits/deletes & untracked files in the recorded Phase 0 baseline until a specific file enters an authorized presentation phase.

### 2. Files Permitted for Narrowly Scoped Presentation Changes *(Phase-by-Phase Only After Approval)*
- `src/styles/{index,default_theme,globals}.css` (and `index.html` only if updating `theme-color`) — **Phase 1** *(note: `RoleBasedRoute.tsx`, `ProtectedRoute.tsx`, and `permissions.ts` remain completely protected; `NotFoundPage.tsx` moves out of Phase 1 into Phase 10 presentation alignment)*
- `src/app/components/design-system/*.tsx` (UI primitives in **Phase 1**; `AppShell.tsx` in **Phase 2**; `DataTable.tsx` optional — zero forced migration)
- `src/app/components/{Sidebar,SearchBar,NotificationDropdown}.tsx` (**Phase 2**) and `FilterBar.tsx` (**Phase 8A**)
- `src/app/components/layouts/DashboardLayout.tsx` — **Phase 3 only**, solely for mounting `DashboardWorkspaceProvider` *(all existing routes, auth, and RBAC behavior unchanged)*
- `src/app/contexts/DashboardWorkspaceContext.tsx` *(new **Phase 3** in-memory session context — no `sessionStorage`)*, `src/app/components/DashboardPage.tsx`, `analytics/*.tsx`, `dashboard/IprDashboardSection.tsx` (**Phases 3–7**)
- Feature pages/modals listed in Sections K/L/M (`BulkUploadDialog.tsx`, `InstitutionalReportGeneratorDialog.tsx`, `SectionAccordionList.tsx`, etc.) strictly during their scheduled **Phases 8–10**, keeping handlers, validations, and API contracts untouched
- `src/app/App.tsx` — **Phase 9 only**, solely for dedicated `/dashboard/report-builder` route registration and routing composition *(preserving all existing routes, authentication, and authorization behavior)*
- `src/app/components/routing/NotFoundPage.tsx` — **Phase 10 only** *(presentation tokens only — no route/auth changes)*

---

## Q. Existing RBAC Discrepancies & Incomplete Workflows *(Observation Only)*

1. **Pre-Existing RBAC Discrepancies (`permissions.ts` — Observe Only, Do Not Fix):**
   - `Sidebar.tsx` links `periodicals`, `professional-developments`, `invited-talks`, `internal-research`, `placements`, and `internships` (plus `patents` & `external-research`) are missing from `hod`/`coordinator`/`faculty` `pages` arrays (`course-files` also omits `authority` from `pages`, though `authority` passes via `lines 228–231`), showing `"Unauthorized Module Access"` to those non-admin roles today.
2. **Confirmed Incomplete Workflows & Verification Needs:**
   - `AnalysisBuilderView.tsx` `Save Widget` runs `console.log('Saved custom widget:', widget)` (`DashboardPage.tsx:572-574`) — no persistence.
   - `MyDashboardsView.tsx` `isNewDashboardOpen` (`line 175`) is unused.
   - `ComparisonStudioView.tsx`, `DataQualityGovernanceView.tsx`, and `DiversityAnalyticsView.tsx` render static arrays instead of live filtered API slices; `ExploreAnalyticsView.tsx` (`217–220`, `542–549`) mixes fallback static numbers with live fields.
   - `DashboardPage.tsx` `filters` resets on route exit (addressed via Phase 3 `DashboardWorkspaceProvider`); `UniversalFilterBar.tsx` lacks `All Filters` disclosure & explicit `Apply` on multi-selects.
   - `/dashboard/report-builder` requires Phase 9 capability-guard design against `canGenerateReports` (`usePermissions` / `useCan`) prior to routing setup.
   - Root `package.json` lacks `lint` and frontend `test` scripts.
