import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useStackedTables } from "../../hooks/useStackedTables";

/** Frame for the other screens in the app: a back button, no sidebar or top bar. */
export function AppPage() {
  const navigate = useNavigate();
  const location = useLocation();
  useStackedTables();

  return (
    <div className="app-screen overflow-y-auto">
      <header className="sticky top-0 z-20 bg-[#F7F9FC] px-4 py-3">
        <button
          type="button"
          aria-label="Back"
          // A screen opened directly has nothing to go back to.
          onClick={() => (location.key === "default" ? navigate("/", { replace: true }) : navigate(-1))}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      </header>
      <main className="px-4 pb-10">
        <Outlet />
      </main>
    </div>
  );
}
