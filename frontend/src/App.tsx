import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { AppLayout } from "./components/layout/AppLayout";
import { LoadingSpinner } from "./components/ui/CommonUI";
import { LoginPage } from "./pages/LoginPage";
import { SetupWizardPage } from "./pages/SetupWizardPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FridgesPage } from "./pages/FridgesPage";
import { FridgeDetailPage } from "./pages/FridgeDetailPage";
import { StorageExplorerPage } from "./pages/StorageExplorerPage";
import { StorageExplorer3DPage } from "./pages/StorageExplorer3DPage";
import { UnitViewPage } from "./pages/UnitViewPage";
import { TrayViewPage } from "./pages/TrayViewPage";
import { BoxesPage } from "./pages/BoxesPage";
import { BoxDetailPage } from "./pages/BoxDetailPage";
import { MyBoxesPage } from "./pages/MyBoxesPage";
import { SamplesPage } from "./pages/SamplesPage";
import { SampleFormPage } from "./pages/SampleFormPage";
import { SampleDetailPage } from "./pages/SampleDetailPage";
import { UsersPage } from "./pages/UsersPage";
import { UserDetailPage } from "./pages/UserDetailPage";
import { ActivityHistoryPage } from "./pages/ActivityHistoryPage";
import { MyActivityPage } from "./pages/MyActivityPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ReportsPage } from "./pages/ReportsPage";
import { SearchResultsPage } from "./pages/SearchResultsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { AppFridge } from "./components/app/AppFridge";
import { AppHome } from "./components/app/AppHome";
import { AppPage } from "./components/app/AppPage";
import { isAppView } from "./native";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, needsSetup } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FC]">
        <LoadingSpinner label="Verifying session..." />
      </div>
    );
  }
  if (needsSetup) {
    return <Navigate to="/setup" replace />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  const { user, loading, needsSetup, setupInProgress } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FC]">
        <LoadingSpinner label="Starting LabVault..." />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/setup"
        element={
          needsSetup || setupInProgress ? (
            <SetupWizardPage />
          ) : user ? (
            <Navigate to="/" replace />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/login"
        element={
          needsSetup ? (
            <Navigate to="/setup" replace />
          ) : user ? (
            <Navigate to="/" replace />
          ) : (
            <LoginPage />
          )
        }
      />

      {isAppView && <Route path="/" element={<ProtectedRoute><AppHome /></ProtectedRoute>} />}
      {isAppView && <Route path="/f/:fridgeId" element={<ProtectedRoute><AppFridge /></ProtectedRoute>} />}

      <Route
        element={
          <ProtectedRoute>
            {isAppView ? <AppPage /> : <AppLayout />}
          </ProtectedRoute>
        }
      >
        {!isAppView && <Route path="/" element={<DashboardPage />} />}

        <Route path="/fridges" element={<AdminRoute><FridgesPage /></AdminRoute>} />
        <Route path="/fridges/:fridgeId" element={<AdminRoute><FridgeDetailPage /></AdminRoute>} />

        <Route path="/storage" element={<StorageExplorerPage />} />
        <Route path="/storage-3d" element={<StorageExplorer3DPage />} />
        <Route path="/storage/:fridgeId" element={<StorageExplorerPage />} />
        <Route path="/storage/:fridgeId/units/:unitCode" element={<UnitViewPage />} />
        <Route path="/storage/:fridgeId/units/:unitCode/trays/:trayCode" element={<TrayViewPage />} />

        <Route path="/boxes" element={<BoxesPage />} />
        <Route path="/my-boxes" element={<MyBoxesPage />} />
        <Route path="/boxes/:boxId" element={<BoxDetailPage />} />

        <Route path="/samples" element={<SamplesPage />} />
        <Route path="/samples/new" element={<SampleFormPage />} />
        <Route path="/samples/:sampleId" element={<SampleDetailPage />} />

        <Route path="/users" element={<AdminRoute><UsersPage /></AdminRoute>} />
        <Route path="/users/:userId" element={<AdminRoute><UserDetailPage /></AdminRoute>} />

        <Route path="/activity" element={<AdminRoute><ActivityHistoryPage /></AdminRoute>} />
        <Route path="/my-activity" element={<MyActivityPage />} />
        <Route path="/profile" element={<ProfilePage />} />

        <Route path="/reports" element={<AdminRoute><ReportsPage /></AdminRoute>} />
        <Route path="/search" element={<SearchResultsPage />} />
        <Route path="/settings" element={<AdminRoute><SettingsPage /></AdminRoute>} />
      </Route>

      <Route path="*" element={<Navigate to={needsSetup ? "/setup" : "/"} replace />} />
    </Routes>
  );
}
