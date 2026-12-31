import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Snowflake,
  Grid3X3,
  Package,
  TestTubes,
  Users,
  History,
  BarChart3,
  Settings,
  LogOut,
  X,
  Search,
  UserCircle,
  PlusCircle,
  Box,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { userInitials } from "../ui/StatusBadge";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const { user, logout, isAdmin, isMember, isPersonnel, roleLabel } = useAuth();

  let sections: NavSection[] = [];

  if (isAdmin) {
    sections = [
      {
        title: "Overview",
        items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, end: true }],
      },
      {
        title: "Storage",
        items: [
          { to: "/fridges", label: "Fridge Management", icon: Snowflake },
          { to: "/storage", label: "Storage Explorer", icon: Grid3X3 },
          { to: "/storage-3d", label: "3D Explorer", icon: Box },
          { to: "/boxes", label: "Box Management", icon: Package },
          { to: "/samples", label: "Sample Management", icon: TestTubes },
        ],
      },
      {
        title: "Administration",
        items: [
          { to: "/users", label: "User Management", icon: Users },
          { to: "/activity", label: "Activity History", icon: History },
          { to: "/reports", label: "Reports", icon: BarChart3 },
          { to: "/settings", label: "Settings", icon: Settings },
        ],
      },
    ];
  } else if (isMember) {
    sections = [
      {
        title: "Workspace",
        items: [
          { to: "/", label: "My Dashboard", icon: LayoutDashboard, end: true },
          { to: "/storage", label: "Storage Explorer", icon: Grid3X3 },
          { to: "/storage-3d", label: "3D Explorer", icon: Box },
          { to: "/my-boxes", label: "My Boxes", icon: Package },
          { to: "/samples", label: "Sample Management", icon: TestTubes },
          { to: "/search", label: "Search Samples", icon: Search },
        ],
      },
      {
        title: "Account",
        items: [
          { to: "/my-activity", label: "My Activity", icon: History },
          { to: "/profile", label: "My Profile", icon: UserCircle },
        ],
      },
    ];
  } else if (isPersonnel) {
    sections = [
      {
        title: "Operations",
        items: [
          { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
          { to: "/storage", label: "Storage Explorer", icon: Grid3X3 },
          { to: "/storage-3d", label: "3D Explorer", icon: Box },
          { to: "/samples/new", label: "Register Samples", icon: PlusCircle },
          { to: "/search", label: "Find Samples", icon: Search },
          { to: "/boxes", label: "Boxes", icon: Package },
        ],
      },
      {
        title: "Personal",
        items: [
          { to: "/my-activity", label: "My Activity", icon: History },
          { to: "/profile", label: "Profile", icon: UserCircle },
        ],
      },
    ];
  } else {
    // Viewer (read-only)
    sections = [
      {
        title: "Browse",
        items: [
          { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
          { to: "/storage", label: "Storage Explorer", icon: Grid3X3 },
          { to: "/storage-3d", label: "3D Explorer", icon: Box },
          { to: "/boxes", label: "Boxes", icon: Package },
          { to: "/samples", label: "Samples", icon: TestTubes },
          { to: "/search", label: "Search Samples", icon: Search },
        ],
      },
      {
        title: "Account",
        items: [{ to: "/profile", label: "My Profile", icon: UserCircle }],
      },
    ];
  }

  const content = (
    <div className="flex h-full flex-col bg-[#142338] text-slate-200 w-64 border-r border-[#0e1928]">
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D9488] text-white shadow-xs">
            <Snowflake className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="text-[15px] font-semibold tracking-tight text-white leading-tight">LabVault</p>
            <p className="text-[10.5px] text-slate-400 leading-tight">Sample Storage</p>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="lg:hidden rounded-md p-1 text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <p className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-widest text-slate-400/75">
              {section.title}
            </p>
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onCloseMobile}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors ${
                      isActive
                        ? "bg-[#0D9488] text-white"
                        : "text-slate-300 hover:bg-white/8 hover:text-white"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0 opacity-90" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5 rounded-lg bg-white/5 px-2.5 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/30 text-xs font-semibold">
            {userInitials(user?.full_name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-white truncate">{user?.full_name}</p>
            <p className="text-[11px] text-slate-400 truncate">{roleLabel}</p>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden lg:block lg:shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={onCloseMobile} />
          <div className="relative z-50 h-full bg-[#142338] pt-[var(--safe-area-inset-top,env(safe-area-inset-top,0px))] pb-[var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px))]">{content}</div>
        </div>
      )}
    </>
  );
}
