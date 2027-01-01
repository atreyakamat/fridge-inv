import { NavLink } from "react-router-dom";
import { Box, Grid3X3, House, Menu, Plus, Search } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const item = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium";

/** Thumb-reach navigation for phones. Everything else stays in the side menu. */
export function MobileNav({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { canWrite, isAdmin } = useAuth();
  const cls = ({ isActive }: { isActive: boolean }) => `${item} ${isActive ? "text-teal-700" : "text-slate-500"}`;

  return (
    <nav
      aria-label="Main"
      className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white pb-[var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px))] lg:hidden"
    >
      <NavLink to="/" end className={cls}>
        <House className="h-5 w-5" />
        Home
      </NavLink>
      {isAdmin ? (
        <NavLink to="/storage" className={cls}>
          <Grid3X3 className="h-5 w-5" />
          Storage
        </NavLink>
      ) : (
        <NavLink to="/storage-3d" className={cls}>
          <Box className="h-5 w-5" />
          3D view
        </NavLink>
      )}
      {canWrite && (
        <NavLink to="/samples/new" className={`${item} text-teal-700`}>
          <span className="flex h-9 w-12 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Plus className="h-5 w-5" />
          </span>
          Add sample
        </NavLink>
      )}
      <NavLink to="/search" className={cls}>
        <Search className="h-5 w-5" />
        Find
      </NavLink>
      <button type="button" onClick={onOpenMenu} className={`${item} text-slate-500`}>
        <Menu className="h-5 w-5" />
        Menu
      </button>
    </nav>
  );
}
