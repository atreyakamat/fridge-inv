import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { MobileNav } from "./MobileNav";
import { useStackedTables } from "../../hooks/useStackedTables";

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  useStackedTables();

  return (
    <div className="min-h-screen flex bg-[#F7F9FC]">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 py-6 pb-28 lg:pb-20 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
      <MobileNav onOpenMenu={() => setMobileOpen(true)} />
    </div>
  );
}
