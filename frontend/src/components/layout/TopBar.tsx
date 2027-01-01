import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, ChevronDown, LogOut, Menu, Search, Settings, UserCircle } from "lucide-react";
import { apiRequest } from "../../api/client";
import type { ActivityLog } from "../../types";
import { useAuth } from "../../context/AuthContext";
import {
  RoleBadge,
  cleanDescription,
  formatRelativeTime,
  humanizeAction,
  userInitials,
} from "../ui/StatusBadge";
import { GlobalSearchModal } from "./GlobalSearchModal";

export function TopBar({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const { user, logout, isAdmin, roleLabel } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<ActivityLog[]>([]);
  const [notifLoaded, setNotifLoaded] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  const toggleNotifications = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setProfileOpen(false);
    if (next && !notifLoaded) {
      apiRequest<ActivityLog[]>("/dashboard/notifications")
        .then((rows) => {
          setNotifications(rows);
          setNotifLoaded(true);
        })
        .catch(() => {});
    }
  };

  return (
    <>
      <header className="no-print sticky top-0 z-30 flex min-h-16 pt-[var(--safe-area-inset-top,env(safe-area-inset-top,0px))] items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>
          <button
            onClick={() => setSearchOpen(true)}
            className="flex w-full min-w-0 max-w-md items-center gap-2.5 rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2 text-sm text-slate-500 hover:border-slate-300 hover:bg-white transition-colors"
          >
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <span className="truncate flex-1 text-left">
              Search<span className="hidden sm:inline"> samples and boxes</span>
            </span>
            <kbd className="hidden sm:inline-block rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
              Ctrl K
            </kbd>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user && (
            <div className="hidden md:block mr-1">
              <RoleBadge role={user.role} />
            </div>
          )}

          {/* Notifications dropdown (backed by real role-scoped activity_logs) */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={toggleNotifications}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
            >
              <Bell className="h-4.5 w-4.5" />
              <span className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden z-50">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Recent Updates
                  </h3>
                  <Link
                    to={isAdmin ? "/activity" : "/my-activity"}
                    onClick={() => setNotifOpen(false)}
                    className="text-xs font-medium text-teal-700 hover:text-teal-800"
                  >
                    View all
                  </Link>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-slate-500">
                      No recent updates to show.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="px-4 py-3 hover:bg-slate-50/70">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {humanizeAction(n.action)}
                          </p>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {formatRelativeTime(n.created_at)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                          {cleanDescription(n.description) || n.entity_label || ""}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile Menu */}
          {user && (
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white pl-1.5 pr-2.5 py-1 hover:bg-slate-50 transition-colors"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#142338] text-[11px] font-semibold text-white">
                  {userInitials(user.full_name)}
                </span>
                <span className="hidden sm:block text-xs font-medium text-slate-800 max-w-[130px] truncate">
                  {user.full_name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user.full_name}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                    <p className="text-[11px] font-medium text-teal-700 mt-1">{roleLabel}</p>
                  </div>
                  <div className="p-1.5">
                    <Link
                      to="/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <UserCircle className="h-4 w-4 text-slate-400" />
                      My Profile
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/settings"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Settings className="h-4 w-4 text-slate-400" />
                        System Settings
                      </Link>
                    )}
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
