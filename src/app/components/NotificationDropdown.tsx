/**
 * NotificationDropdown — Self-contained notification panel.
 *
 * Extracted from Sidebar.tsx to reduce its responsibility.
 * Includes visibility-aware polling (pauses when tab is hidden)
 * and a configurable poll interval (default 30s).
 */

import React, { useState, useEffect, useCallback, useId, useRef } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const POLL_INTERVAL_MS = 30_000; // 30 seconds (was 10s)

interface Notification {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export function NotificationDropdown() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  const fetchNotifications = useCallback(async () => {
    if (!user?.token) return;
    // Skip if tab is hidden (visibility-aware polling)
    if (document.visibilityState === 'hidden') return;

    try {
      const res = await fetch(`${API_BASE}/api/notifications`, {
        headers: { Authorization: `Bearer ${user.token}` },
      });
      const data = await res.json();
      if (data.success) {
        setNotifications(data.data);
      }
    } catch (e) {
      console.error('Notification fetch error:', e);
    }
  }, [user?.token]);

  // Start/stop polling based on visibility
  useEffect(() => {
    fetchNotifications();
    intervalRef.current = setInterval(fetchNotifications, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Re-fetch immediately when tab becomes visible
        fetchNotifications();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchNotifications]);

  const closeNotifications = useCallback((restoreFocus = false) => {
    setShowNotifications(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  // Close popover on click outside or Escape without touching notification polling
  useEffect(() => {
    if (!showNotifications) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeNotifications(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeNotifications(true);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [showNotifications, closeNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAsRead = async (id: string) => {
    if (!user?.token) return;
    try {
      await fetch(`${API_BASE}/api/notifications/${id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${user.token}` },
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch (e) {
      console.error('Mark as read error:', e);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setShowNotifications(!showNotifications)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={showNotifications}
        aria-controls={showNotifications ? popoverId : undefined}
        title="Notifications"
        className="p-2 hover:bg-white rounded-md transition-colors text-[#475569] hover:text-[#2957A4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] relative"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#B42318] rounded-full ring-2 ring-[#F8FAFC]" />
        )}
      </button>

      {showNotifications && (
        <div
          id={popoverId}
          role="region"
          aria-label="Notifications"
          className="absolute bottom-12 left-0 w-[min(288px,calc(100vw-2rem))] bg-white rounded-xl shadow-xl border border-[#E2E8F0] z-50 text-[#201E1E] p-3 max-h-80 overflow-y-auto"
        >
          <div className="flex justify-between items-center mb-2 pb-2 border-b border-[#E2E8F0]">
            <span className="font-semibold text-xs text-[#201E1E] flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#2957A4]" />
              Notifications ({unreadCount})
            </span>
            <button
              type="button"
              onClick={() => closeNotifications(true)}
              className="text-[#475569] hover:text-[#201E1E] text-xs px-2 py-0.5 rounded hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
            >
              Close
            </button>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#475569] text-center py-4">No notifications</p>
          ) : (
            <div className="space-y-1.5">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.isRead) markAsRead(n.id);
                  }}
                  className={`w-full p-2.5 rounded-lg text-xs transition-colors cursor-pointer text-left border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                    n.isRead
                      ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9]'
                      : 'bg-[#EEF3FB] border-[#2957A4]/20 text-[#201E1E] font-medium hover:bg-[#E2EAF7]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#201E1E]">{n.title}</p>
                    {!n.isRead && (
                      <span className="inline-flex items-center shrink-0 mt-1">
                        <span className="w-2 h-2 rounded-full bg-[#2957A4]" aria-hidden="true" />
                        <span className="sr-only">Unread notification</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[#475569]">{n.message}</p>
                  <span className="text-[11px] text-[#475569] block mt-1">
                    {new Date(n.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
