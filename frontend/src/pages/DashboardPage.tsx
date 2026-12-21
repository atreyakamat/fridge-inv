import { useAuth } from "../context/AuthContext";
import { AdminDashboard } from "./dashboards/AdminDashboard";
import { MemberDashboard } from "./dashboards/MemberDashboard";
import { PersonnelDashboard } from "./dashboards/PersonnelDashboard";

export function DashboardPage() {
  const { isAdmin, isPersonnel } = useAuth();

  if (isAdmin) return <AdminDashboard />;
  if (isPersonnel) return <PersonnelDashboard />;
  return <MemberDashboard />;
}
