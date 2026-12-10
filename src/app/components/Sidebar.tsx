import React, { useEffect, useId, useMemo, useRef } from 'react';
import {
  Home,
  Users,
  BookOpen,
  GraduationCap,
  ClipboardCheck,
  Calendar,
  Shield,
  Target,
  LogOut,
  TrendingUp,
  Briefcase,
  Star,
  ChevronDown,
  FlaskConical,
  Building2,
  Settings,
  Trophy,
  Award,
  Video,
  Mic,
  Newspaper,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSystemConfig } from '../contexts/SystemConfigContext';
import { getRoleDisplayName } from '../config/permissions';
import { SearchBar } from './SearchBar';
import { NotificationDropdown } from './NotificationDropdown';
import christLogo from '../../assets/logo.png';
import { useSidebarWidth, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH } from '../hooks/useSidebarWidth';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface SidebarProps {
  currentPage?: string;
  onNavigate?: (page: string) => void;
  drawerId?: string;
  isDesktop?: boolean;
  isDrawerOpen?: boolean;
  onCloseDrawer?: () => void;
  sidebarWidthState?: ReturnType<typeof useSidebarWidth>;
}

interface SidebarViewProps extends SidebarProps {
  widthState: ReturnType<typeof useSidebarWidth>;
}

/**
 * Sidebar — CHRIST (Deemed to be University) IQAC Institutional Navigation
 * - Light-first enterprise SaaS surface (#FFFFFF, border #E2E8F0)
 * - CHRIST Blue (#2957A4) active indicator & CHRIST Gold (#D2AE6D) subtle accent bar
 * - Persistent resizable desktop sidebar (>= 1280px) & accessible off-canvas drawer (< 1280px)
 */
export function Sidebar(props: SidebarProps) {
  if (props.sidebarWidthState) {
    return <SidebarView {...props} widthState={props.sidebarWidthState} />;
  }
  return <StandaloneSidebar {...props} />;
}

function StandaloneSidebar(props: SidebarProps) {
  const widthState = useSidebarWidth();
  return <SidebarView {...props} widthState={widthState} />;
}

function SidebarView({
  currentPage = 'dashboard',
  onNavigate,
  drawerId,
  isDesktop = true,
  isDrawerOpen = false,
  onCloseDrawer,
  widthState,
}: SidebarViewProps) {
  const { user, logout } = useAuth();
  const { isSystemAdmin, isModuleEnabled } = useSystemConfig();
  const {
    sidebarWidth,
    isResizing,
    startResizing,
    handleKeyDown,
    resetSidebarWidth,
  } = widthState;

  const asideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const navBaseId = useId();
  const isDrawerMode = !isDesktop;
  const isHidden = isDrawerMode && !isDrawerOpen;

  // Trap focus and support Escape key when open as modal drawer (< 1280px)
  useEffect(() => {
    if (!isDrawerMode || !isDrawerOpen) {
      return;
    }

    const focusTimer = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const handleDrawerKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented) {
          return;
        }
        event.preventDefault();
        onCloseDrawer?.();
        return;
      }

      if (event.key !== 'Tab' || !asideRef.current) {
        return;
      }

      const focusables = Array.from(
        asideRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !asideRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !asideRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDrawerKeyDown);
    return () => {
      cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', handleDrawerKeyDown);
    };
  }, [isDrawerMode, isDrawerOpen, onCloseDrawer]);

  const coreNavSections = useMemo(
    () => [
      {
        groupTitle: 'OVERVIEW',
        items: [{ icon: Home, label: 'Dashboard', key: 'dashboard' }],
      },
      {
        groupTitle: 'ACADEMICS & RESEARCH',
        items: [
          {
            icon: Trophy,
            label: 'Achievements',
            key: 'achievements',
            children: [
              { label: 'Awards', key: 'awards', icon: Award },
              { label: 'Periodicals', key: 'periodicals', icon: Newspaper },
            ],
          },
          {
            icon: GraduationCap,
            label: 'Academics',
            key: 'academics',
            children: [
              {
                icon: Users,
                label: 'Faculty Management',
                key: 'faculty-management',
                children: [
                  { label: 'Faculty Details', key: 'faculty-details', icon: Users },
                  { label: 'Professional Developments', key: 'professional-developments', icon: TrendingUp },
                  { label: 'Invited Talks', key: 'invited-talks', icon: Mic },
                  { label: 'E-Contents', key: 'e-contents', icon: Video },
                ],
              },
              { label: 'Student Details', key: 'student-details', icon: BookOpen },
              { label: 'Department Details', key: 'department-details', icon: Building2 },
              { label: 'Departmental Activities', key: 'departmental-activities', icon: Calendar },
              {
                label: 'Research & Innovation',
                key: 'research',
                icon: FlaskConical,
                children: [
                  { label: 'Research Metrics Grid', key: 'research-metrics' },
                  { label: 'Consultancy Projects', key: 'consultancy-projects' },
                  { label: 'Publications', key: 'publications' },
                  {
                    label: 'Sponsored Research',
                    key: 'sponsored-grants',
                    children: [
                      { label: 'External Research', key: 'sponsored-research' },
                      { label: 'Internal Research', key: 'internal-research' },
                    ],
                  },
                  {
                    label: 'IPRs',
                    key: 'iprs',
                    children: [
                      { label: 'Patents', key: 'research-innovation' },
                      { label: 'Copyrights', key: 'copyrights' },
                    ],
                  },
                ],
              },
              {
                label: 'Placements & Internships',
                key: 'placements-internships-group',
                icon: Briefcase,
                children: [
                  { label: 'Placements', key: 'placements' },
                  { label: 'Internships', key: 'internships' },
                ],
              },
            ],
          },
        ],
      },
      {
        groupTitle: 'QUALITY & ACCREDITATION',
        items: [
          {
            icon: ClipboardCheck,
            label: 'Accreditation',
            key: 'accreditation',
            children: [
              { label: 'NAAC Accreditation', key: 'naac-accreditation' },
              { label: 'NBA Tracking', key: 'nba-tracking' },
            ],
          },
          {
            icon: TrendingUp,
            label: 'Rankings',
            key: 'ranking',
            children: [
              { label: 'NIRF Ranking', key: 'nirf-ranking' },
              { label: 'India Today MDRA', key: 'india-today-ranking' },
              { label: 'THE World Ranking', key: 'the-world-ranking' },
              { label: 'QS India Rank', key: 'qs-india-ranking' },
            ],
          },
          {
            icon: Star,
            label: 'Centre of Excellence',
            key: 'centre-excellence',
          },
          {
            icon: Target,
            label: 'Strategic Plan',
            key: 'strategic-plan',
          },
        ],
      },
    ],
    []
  );

  const adminSystemItems = useMemo(
    () => [
      { icon: Settings, label: 'System Administration V2.0', key: 'system-admin' },
      { icon: Users, label: 'User Roles & Permissions', key: 'user-roles' },
      { icon: Shield, label: 'User Management', key: 'user-management' },
    ],
    []
  );

  const [openSubmenus, setOpenSubmenus] = React.useState<Record<string, boolean>>({});

  const toggleSubmenu = (key: string) => {
    setOpenSubmenus((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const isKeyActive = (item: any): boolean => {
    if (currentPage === item.key) return true;
    if (item.children) {
      return item.children.some((c: any) => isKeyActive(c));
    }
    return false;
  };

  const renderSubItems = (items: any[], depth = 1) => {
    return items
      .filter((sub) => isModuleEnabled(sub.key))
      .map((sub) => {
        if (sub.children && sub.children.length > 0) {
          const isSubChildActive = isKeyActive(sub);
          const isSubOpen = openSubmenus[sub.key] ?? isSubChildActive;
          const SubIcon = sub.icon;
          const submenuId = `${navBaseId}-sub-${sub.key}`;

          return (
            <div key={sub.key} className="relative w-full my-0.5">
              <button
                type="button"
                onClick={() => toggleSubmenu(sub.key)}
                aria-expanded={isSubOpen}
                aria-controls={submenuId}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  isSubChildActive
                    ? 'bg-[#EEF3FB]/70 text-[#2957A4] font-semibold'
                    : isSubOpen
                    ? 'bg-[#F8FAFC] text-[#201E1E] font-medium'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#201E1E]'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  {SubIcon && (
                    <SubIcon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSubChildActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                      }`}
                    />
                  )}
                  <span className="truncate">{sub.label}</span>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 motion-reduce:transition-none shrink-0 ${
                    isSubChildActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                  } ${isSubOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isSubOpen && (
                <div
                  id={submenuId}
                  className="pl-2 pr-1 py-0.5 space-y-0.5 border-l border-[#E2E8F0] ml-2 mt-1"
                >
                  {renderSubItems(sub.children, depth + 1)}
                </div>
              )}
            </div>
          );
        }

        const isSubActive = currentPage === sub.key;
        const SubIcon = sub.icon;

        return (
          <button
            key={sub.key}
            type="button"
            onClick={() => onNavigate?.(sub.key)}
            aria-current={isSubActive ? 'page' : undefined}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
              isSubActive
                ? 'bg-[#EEF3FB] text-[#2957A4] font-semibold'
                : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#201E1E]'
            }`}
          >
            {SubIcon ? (
              <SubIcon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSubActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                }`}
              />
            ) : (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                  isSubActive ? 'bg-[#2957A4]' : 'bg-[#94A3B8]'
                }`}
              />
            )}
            <span className="truncate">{sub.label}</span>
          </button>
        );
      });
  };

  return (
    <aside
      ref={asideRef}
      id={drawerId}
      role={!isDesktop && isDrawerOpen ? 'dialog' : undefined}
      aria-modal={!isDesktop && isDrawerOpen ? true : undefined}
      aria-label={!isDesktop && isDrawerOpen ? 'Application navigation menu' : 'Primary navigation'}
      aria-hidden={isHidden ? true : undefined}
      className={`fixed left-0 top-0 h-screen bg-white text-[#201E1E] flex flex-col border-r border-[#E2E8F0] select-none group/sidebar w-[min(86vw,300px)] xl:w-[var(--sidebar-width,256px)] ${
        isDesktop
          ? 'z-40 translate-x-0 visible pointer-events-auto shadow-xs'
          : isDrawerOpen
          ? 'z-50 translate-x-0 visible pointer-events-auto shadow-2xl'
          : 'z-50 -translate-x-full invisible pointer-events-none'
      } ${
        isResizing
          ? 'transition-none'
          : 'transition-[transform,width,visibility] duration-200 ease-out motion-reduce:transition-none'
      }`}
    >
      {/* Interactive Desktop Drag Resize Handle (>= 1280px) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar width"
        aria-valuenow={sidebarWidth}
        aria-valuemin={MIN_SIDEBAR_WIDTH}
        aria-valuemax={MAX_SIDEBAR_WIDTH}
        tabIndex={isDesktop ? 0 : -1}
        onPointerDown={startResizing}
        onDoubleClick={resetSidebarWidth}
        onKeyDown={handleKeyDown}
        title="Drag to resize sidebar (Double click to reset to 256px)"
        className={`hidden xl:block absolute top-0 right-0 w-2 h-full cursor-col-resize z-50 hover:bg-[#2957A4]/15 focus-visible:bg-[#2957A4]/25 focus-visible:outline-none transition-colors ${
          isResizing ? 'bg-[#2957A4]/25' : ''
        }`}
      >
        <div
          className={`absolute top-1/2 -translate-y-1/2 right-0.5 w-1 h-8 rounded-full transition-colors ${
            isResizing
              ? 'bg-[#2957A4]'
              : 'bg-[#CBD5E1] group-hover/sidebar:bg-[#2957A4]/70'
          }`}
        />
      </div>

      {/* 1. Official Institutional Brand Header */}
      <div className="bg-white border-b border-[#E2E8F0] shrink-0">
        <div className="px-3.5 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-center bg-white rounded-lg py-1">
              <img
                src={christLogo}
                alt="CHRIST (Deemed to be University)"
                className="w-full h-11 sm:h-12 object-contain object-center"
                loading="eager"
              />
            </div>
            <p className="mt-1.5 text-center text-[11px] font-semibold text-[#475569] uppercase tracking-wider leading-tight">
              Internal Quality Assurance Cell
            </p>
          </div>

          {!isDesktop && (
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => onCloseDrawer?.()}
              aria-label="Close navigation menu"
              className="xl:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#201E1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] shrink-0 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {/* Restrained CHRIST Gold accent hairline */}
        <div className="h-0.5 w-full bg-[#D2AE6D]" aria-hidden="true" />
      </div>

      {/* 2. User Profile Card */}
      {user && (
        <div className="px-3.5 pt-3 pb-1 shrink-0">
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#2957A4] text-white flex items-center justify-center font-semibold text-xs shrink-0">
              {(user.name || user.username || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p
                className="text-xs font-semibold text-[#201E1E] truncate leading-tight"
                title={user.name || user.username || 'System Administrator'}
              >
                {user.name || user.username || 'System Administrator'}
              </p>
              <p className="text-xs text-[#475569] font-normal truncate flex items-center gap-1 mt-0.5">
                <span>{getRoleDisplayName(user.role)}</span>
                {user.department ? (
                  <span className="text-[#475569] truncate" title={user.department}>
                    • {user.department}
                  </span>
                ) : (
                  <span className="text-[#475569]">• University-wide</span>
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3. Search Bar */}
      <div className="px-3.5 py-2 shrink-0">
        <SearchBar onNavigate={onNavigate} />
      </div>

      {/* 4. Scrollable Navigation Menu */}
      <nav
        aria-label="Primary module navigation"
        className="flex-1 min-h-0 px-3 space-y-4 overflow-y-auto overflow-x-hidden py-1"
      >
        {coreNavSections.map((section, idx) => (
          <div key={idx} className="space-y-1">
            <p className="px-2.5 text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
              {section.groupTitle}
            </p>
            <div className="space-y-0.5">
              {section.items
                .filter((item) => isModuleEnabled(item.key))
                .map((item) => {
                  const Icon = item.icon;

                  // Expandable items with children
                  if ('children' in item && item.children) {
                    const isChildActive = isKeyActive(item);
                    const isOpen = openSubmenus[item.key] ?? isChildActive;
                    const groupSubmenuId = `${navBaseId}-group-${item.key}`;

                    return (
                      <div key={item.key} className="relative w-full">
                        <button
                          type="button"
                          onClick={() => toggleSubmenu(item.key)}
                          aria-expanded={isOpen}
                          aria-controls={groupSubmenuId}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                            isChildActive
                              ? 'bg-[#EEF3FB]/70 text-[#2957A4] font-semibold'
                              : isOpen
                              ? 'bg-[#F8FAFC] text-[#201E1E] font-medium'
                              : 'text-[#334155] font-medium hover:bg-[#F1F5F9] hover:text-[#201E1E]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isChildActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                              }`}
                            />
                            <span className="text-xs truncate">{item.label}</span>
                          </div>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-200 motion-reduce:transition-none shrink-0 ${
                              isChildActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                            } ${isOpen ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {isOpen && (
                          <div
                            id={groupSubmenuId}
                            className="pl-2.5 pr-1 py-1 space-y-0.5 border-l border-[#E2E8F0] ml-4 mt-1"
                          >
                            {renderSubItems(item.children)}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const isActive = currentPage === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onNavigate?.(item.key)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                        isActive
                          ? 'bg-[#EEF3FB] text-[#2957A4] font-semibold border-l-[3px] border-[#2957A4] pl-[9px]'
                          : 'text-[#334155] font-medium hover:bg-[#F1F5F9] hover:text-[#201E1E]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                        }`}
                      />
                      <span className="text-xs truncate">{item.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}

        {/* 5. System Controls (Exclusive to System Administrators) */}
        {isSystemAdmin && (
          <div className="space-y-1 pt-2 border-t border-[#E2E8F0]">
            <p className="px-2.5 text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
              ADMINISTRATION
            </p>
            <div className="space-y-0.5">
              {adminSystemItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentPage === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onNavigate?.(item.key)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                      isActive
                        ? 'bg-[#EEF3FB] text-[#2957A4] font-semibold border-l-[3px] border-[#2957A4] pl-[9px]'
                        : 'text-[#334155] font-medium hover:bg-[#F1F5F9] hover:text-[#201E1E]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                      }`}
                    />
                    <span className="text-xs truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* 6. Institutional Bottom Utility Bar */}
      <div className="p-3 border-t border-[#E2E8F0] bg-white shrink-0">
        <div className="flex items-center justify-between bg-[#F8FAFC] rounded-lg p-1 border border-[#E2E8F0]">
          <NotificationDropdown />

          <button
            type="button"
            onClick={() => onNavigate?.('dashboard')}
            aria-label="Dashboard Overview"
            title="Dashboard Overview"
            className="p-2 hover:bg-white rounded-md transition-colors text-[#475569] hover:text-[#2957A4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
          >
            <Home className="w-4 h-4" />
          </button>

          {isSystemAdmin && (
            <button
              type="button"
              onClick={() => onNavigate?.('system-admin')}
              aria-label="System Administration V2.0"
              title="System Administration V2.0"
              className="p-2 hover:bg-white rounded-md transition-colors text-[#475569] hover:text-[#2957A4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={logout}
            aria-label="Sign Out"
            title="Sign Out"
            className="p-2 hover:bg-[#FEE4E2] rounded-md transition-colors text-[#475569] hover:text-[#B42318] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B42318]"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-2 text-center">
          <p className="text-[11px] text-[#64748B] font-medium">
            CHRIST (Deemed to be University)
          </p>
        </div>
      </div>
    </aside>
  );
}
