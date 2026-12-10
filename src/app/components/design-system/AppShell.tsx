import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { Sidebar } from '../Sidebar';
import { useSidebarWidth } from '../../hooks/useSidebarWidth';
import christLogo from '../../../assets/logo.png';

export interface AppShellProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  children: React.ReactNode;
  className?: string;
  hideSidebar?: boolean;
}

const DESKTOP_MEDIA_QUERY = '(min-width: 1280px)';

export function AppShell({
  currentPage,
  onNavigate,
  children,
  className = '',
  hideSidebar = false,
}: AppShellProps) {
  const sidebarWidthState = useSidebarWidth();
  const { isResizing } = sidebarWidthState;
  const drawerId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return true;
    }
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
  });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Track the 1280px (xl) breakpoint and auto-reset overlay drawer state on desktop resize
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const handleChange = (e: MediaQueryListEvent) => {
      setIsDesktop(e.matches);
      if (e.matches) {
        setIsDrawerOpen(false);
      }
    };

    setIsDesktop(mql.matches);
    if (mql.matches) {
      setIsDrawerOpen(false);
    }

    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  // Prevent background page scroll while mobile/tablet drawer is open
  useEffect(() => {
    if (hideSidebar || isDesktop || !isDrawerOpen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [hideSidebar, isDesktop, isDrawerOpen]);

  const closeDrawer = useCallback((restoreFocus = true) => {
    setIsDrawerOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        menuButtonRef.current?.focus();
      });
    }
  }, []);

  const handleNavigate = useCallback(
    (page: string) => {
      onNavigate(page);
      if (!isDesktop && isDrawerOpen) {
        setIsDrawerOpen(false);
      }
    },
    [onNavigate, isDesktop, isDrawerOpen]
  );

  return (
    <div
      className={`min-h-screen bg-[#F8FAFC] text-[#201E1E] flex ${
        isResizing ? 'select-none cursor-col-resize' : ''
      }`}
    >
      <a
        href="#iqac-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-[#2957A4] focus:text-white focus:text-xs focus:font-semibold focus:shadow-md focus:outline-none"
      >
        Skip to main content
      </a>

      {/* Modal backdrop for tablet/mobile drawer (< 1280px) */}
      {!hideSidebar && !isDesktop && isDrawerOpen && (
        <div
          className="xl:hidden fixed inset-0 z-40 bg-[#0F172A]/40 backdrop-blur-[1px] transition-opacity motion-reduce:transition-none"
          aria-hidden="true"
          onClick={() => closeDrawer(true)}
        />
      )}

      {/* Single-instance Sidebar: fixed & resizable on >= 1280px, off-canvas drawer below */}
      {!hideSidebar && (
        <Sidebar
          currentPage={currentPage}
          onNavigate={handleNavigate}
          drawerId={drawerId}
          isDesktop={isDesktop}
          isDrawerOpen={isDrawerOpen}
          onCloseDrawer={() => closeDrawer(true)}
          sidebarWidthState={sidebarWidthState}
        />
      )}

      {/* Coordinated workspace column */}
      <div
        className={`flex-1 min-w-0 flex flex-col ml-0 ${
          !hideSidebar ? 'xl:ml-[var(--sidebar-width,256px)]' : ''
        } ${
          isResizing
            ? 'transition-none'
            : 'transition-[margin] duration-150 ease-out motion-reduce:transition-none'
        }`}
      >
        {/* Tablet & Mobile Application Header (< 1280px) */}
        {!hideSidebar && (
          <header className="xl:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setIsDrawerOpen((prev) => !prev)}
                aria-label={isDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={isDrawerOpen}
                aria-controls={drawerId}
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E8F0] bg-white text-[#201E1E] hover:bg-[#F1F5F9] hover:border-[#CBD5E1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] shrink-0 transition-colors"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={christLogo}
                  alt="CHRIST (Deemed to be University)"
                  className="h-7 w-auto object-contain shrink-0"
                  loading="eager"
                />
                <span
                  className="h-5 w-px bg-[#D2AE6D]/80 shrink-0"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[#2957A4] tracking-wide truncate">
                  IQAC Platform
                </span>
              </div>
            </div>

            {currentPage && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] capitalize shrink-0">
                {currentPage.replace(/-/g, ' ')}
              </span>
            )}
          </header>
        )}

        {/* Main Content Area */}
        <main
          id="iqac-main-content"
          tabIndex={-1}
          className={`flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6 focus:outline-none ${className}`}
        >
          <div className="max-w-[1600px] w-full mx-auto space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
