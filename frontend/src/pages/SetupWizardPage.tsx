import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Snowflake,
  Check,
  UserPlus,
  ShieldCheck,
  Plus,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Trash2,
  Building2,
  Layers,
  Edit2,
  Sparkles,
} from "lucide-react";
import { apiRequest } from "../api/client";
import type { Fridge, Fridge3D, User, UserRole } from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { RoleBadge } from "../components/ui/StatusBadge";
import { Freezer3DCanvas } from "../components/3d/Freezer3DCanvas";

const STAGES = [
  { id: 1, label: "Welcome" },
  { id: 2, label: "Administrator" },
  { id: 3, label: "Laboratory" },
  { id: 4, label: "Users" },
  { id: 5, label: "Fridges" },
  { id: 6, label: "Generate Storage" },
  { id: 7, label: "Review" },
  { id: 8, label: "Complete" },
];

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMIN: "Complete laboratory administration, users, fridges, storage, samples, and reports.",
  MEMBER: "Personal workspace, assigned boxes, sample registration, and permitted operations.",
  LAB_USER: "Daily bench sample registration, serial lookup, and storage operations.",
  VIEWER: "Read-only access to permitted storage, box, and sample records.",
};

interface DraftUser {
  id: string;
  full_name: string;
  username: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  password: string;
}

interface DraftFridge {
  id: string;
  code: string;
  name: string;
  location: string;
  department: string;
  temperature_info: string;
  description: string;
  notes: string;
}

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score++;
  if (score <= 1) return { score: 1, label: "Weak", color: "bg-red-500" };
  if (score === 2) return { score: 2, label: "Fair", color: "bg-amber-500" };
  if (score === 3) return { score: 3, label: "Good", color: "bg-blue-500" };
  return { score: 4, label: "Strong", color: "bg-emerald-500" };
}

export function SetupWizardPage() {
  const navigate = useNavigate();
  const { user, completeSetupLogin, setSetupInProgress } = useAuth();
  const { showToast } = useToast();

  // Stage 1..8
  const [stage, setStage] = useState<number>(user ? 3 : 1);

  // Stage 2: First Admin
  const [adminName, setAdminName] = useState("");
  const [adminUsername, setAdminUsername] = useState("admin");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPw, setAdminPw] = useState("");
  const [adminConfirmPw, setAdminConfirmPw] = useState("");
  const [showAdminPw, setShowAdminPw] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminErr, setAdminErr] = useState<string | null>(null);

  // Stage 3: Lab Config
  const [labName, setLabName] = useState("");
  const [labCode, setLabCode] = useState("LAB-01");
  const [department, setDepartment] = useState("");
  const [institution, setInstitution] = useState("");
  const [physicalLocation, setPhysicalLocation] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [labDesc, setLabDesc] = useState("");
  const [labBusy, setLabBusy] = useState(false);
  const [labErr, setLabErr] = useState<string | null>(null);

  // Stage 4: Staged Users (committed on Stage 6 so admin can add/edit/remove freely!)
  const [draftUsers, setDraftUsers] = useState<DraftUser[]>([]);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [uName, setUName] = useState("");
  const [uUsername, setUUsername] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uRole, setURole] = useState<UserRole>("LAB_USER");
  const [uActive, setUActive] = useState(true);
  const [uPw, setUPw] = useState("");
  const [showUPw, setShowUPw] = useState(false);
  const [uErr, setUErr] = useState<string | null>(null);

  // Stage 5: Staged Fridges (generated transactionally in Stage 6!)
  const [draftFridges, setDraftFridges] = useState<DraftFridge[]>([]);
  const [fCode, setFCode] = useState("F01");
  const [fName, setFName] = useState("Fridge 01");
  const [fLocation, setFLocation] = useState("");
  const [fDept, setFDept] = useState("");
  const [fTemp, setFTemp] = useState("-80°C");
  const [fDesc, setFDesc] = useState("");
  const [fNotes, setFNotes] = useState("");
  const [fErr, setFErr] = useState<string | null>(null);

  // Stage 6: Generation State
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genLog, setGenLog] = useState<string[]>([]);
  const [genError, setGenError] = useState<string | null>(null);
  const [committedUsers, setCommittedUsers] = useState<User[]>([]);
  const [committedFridges, setCommittedFridges] = useState<Fridge[]>([]);
  const [previewFridge3D, setPreviewFridge3D] = useState<Fridge3D | null>(null);

  const pwMeter = passwordStrength(adminPw);

  const submitAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminErr(null);
    if (adminPw !== adminConfirmPw) {
      setAdminErr("Passwords do not match.");
      return;
    }
    setAdminBusy(true);
    try {
      const res = await apiRequest<User>("/setup/admin", {
        method: "POST",
        body: JSON.stringify({
          lab_name: labName.trim() || "My Laboratory",
          lab_code: labCode.trim() || "LAB-01",
          full_name: adminName.trim(),
          username: adminUsername.trim().toLowerCase(),
          email: adminEmail.trim().toLowerCase(),
          password: adminPw,
        }),
      });
      completeSetupLogin(res);
      setContactEmail(adminEmail.trim().toLowerCase());
      setAdminPw("");
      setAdminConfirmPw("");
      showToast("Administrator created & initial setup locked");
      setStage(3);
    } catch (err) {
      setAdminErr(err instanceof Error ? err.message : "Failed to create administrator");
    } finally {
      setAdminBusy(false);
    }
  };

  const submitLab = async (e: React.FormEvent) => {
    e.preventDefault();
    setLabErr(null);
    setLabBusy(true);
    try {
      await apiRequest("/setup/laboratory", {
        method: "PUT",
        body: JSON.stringify({
          lab_name: labName.trim(),
          lab_code: labCode.trim().toUpperCase(),
          department: department.trim() || null,
          institution: institution.trim() || null,
          physical_location: physicalLocation.trim() || null,
          contact_email: contactEmail.trim() || null,
          description: labDesc.trim() || null,
        }),
      });
      setFDept(department.trim());
      setFLocation(physicalLocation.trim());
      showToast("Laboratory profile saved");
      setStage(4);
    } catch (err) {
      setLabErr(err instanceof Error ? err.message : "Failed to save laboratory profile");
    } finally {
      setLabBusy(false);
    }
  };

  const saveDraftUser = (e: React.FormEvent) => {
    e.preventDefault();
    setUErr(null);
    const uname = uUsername.trim().toLowerCase();
    const mail = uEmail.trim().toLowerCase();

    if (uname === user?.username) {
      setUErr("This username belongs to the administrator account.");
      return;
    }
    if (draftUsers.some((u) => u.username === uname && u.id !== editingUserId)) {
      setUErr("Username already exists in the list.");
      return;
    }
    if (draftUsers.some((u) => u.email === mail && u.id !== editingUserId)) {
      setUErr("Email already exists in the list.");
      return;
    }

    const entry: DraftUser = {
      id: editingUserId || String(Date.now()),
      full_name: uName.trim(),
      username: uname,
      email: mail,
      role: uRole,
      is_active: uActive,
      password: uPw,
    };

    if (editingUserId) {
      setDraftUsers((prev) => prev.map((u) => (u.id === editingUserId ? entry : u)));
      setEditingUserId(null);
    } else {
      setDraftUsers((prev) => [...prev, entry]);
    }
    setUName("");
    setUUsername("");
    setUEmail("");
    setUPw("");
    setURole("LAB_USER");
    setUActive(true);
  };

  const editDraftUser = (u: DraftUser) => {
    setEditingUserId(u.id);
    setUName(u.full_name);
    setUUsername(u.username);
    setUEmail(u.email);
    setURole(u.role);
    setUActive(u.is_active);
    setUPw(u.password);
  };

  const addDraftFridge = (e: React.FormEvent) => {
    e.preventDefault();
    setFErr(null);
    const code = fCode.trim().toUpperCase();
    if (draftFridges.some((f) => f.code === code)) {
      setFErr(`Fridge ID ${code} is already staged.`);
      return;
    }
    const next: DraftFridge = {
      id: String(Date.now()),
      code,
      name: fName.trim(),
      location: fLocation.trim(),
      department: fDept.trim(),
      temperature_info: fTemp.trim(),
      description: fDesc.trim(),
      notes: fNotes.trim(),
    };
    const updated = [...draftFridges, next];
    setDraftFridges(updated);
    const nextNum = String(updated.length + 1).padStart(2, "0");
    setFCode(`F${nextNum}`);
    setFName(`Fridge ${nextNum}`);
    setFDesc("");
    setFNotes("");
  };

  const addPresetFridges = () => {
    const loc = physicalLocation.trim() || "Main Laboratory";
    const presets: DraftFridge[] = [
      { id: "p1", code: "F01", name: "Fridge 01", location: `${loc} — North Wall`, department: department.trim(), temperature_info: "-80°C", description: "Primary ultra-low freezer", notes: "" },
      { id: "p2", code: "F02", name: "Fridge 02", location: `${loc} — East Wall`, department: department.trim(), temperature_info: "-20°C", description: "Secondary storage freezer", notes: "" },
      { id: "p3", code: "F03", name: "Fridge 03", location: `${loc} — Archive Bay`, department: department.trim(), temperature_info: "-80°C", description: "Archive & backup freezer", notes: "" },
    ];
    const existingCodes = new Set(draftFridges.map((d) => d.code));
    const toAdd = presets.filter((p) => !existingCodes.has(p.code));
    const merged = [...draftFridges, ...toAdd];
    setDraftFridges(merged);
    const nextNum = String(merged.length + 1).padStart(2, "0");
    setFCode(`F${nextNum}`);
    setFName(`Fridge ${nextNum}`);
  };

  const runGeneration = async () => {
    setGenerating(true);
    setGenError(null);
    setGenLog([]);
    setGenProgress(5);

    const totalTasks = Math.max(1, draftUsers.length + draftFridges.length);
    let done = 0;

    try {
      const createdU: User[] = [...committedUsers];
      for (const du of draftUsers) {
        if (createdU.some((c) => c.username === du.username)) {
          done++;
          continue;
        }
        setGenLog((l) => [...l, `Creating user ${du.full_name} (@${du.username}, ${du.role})...`]);
        const res = await apiRequest<User>("/users", {
          method: "POST",
          body: JSON.stringify({
            full_name: du.full_name,
            username: du.username,
            email: du.email,
            role: du.role,
            is_active: du.is_active,
            password: du.password,
          }),
        });
        createdU.push(res);
        setCommittedUsers([...createdU]);
        done++;
        setGenProgress(Math.round((done / totalTasks) * 90) + 5);
      }

      const createdF: Fridge[] = [...committedFridges];
      for (const df of draftFridges) {
        if (createdF.some((c) => c.code === df.code)) {
          done++;
          continue;
        }
        setGenLog((l) => [
          ...l,
          `Generating ${df.code} (${df.name}): 25 units · 100 trays · 400 EMPTY boxes...`,
        ]);
        const res = await apiRequest<Fridge>("/fridges", {
          method: "POST",
          body: JSON.stringify({
            code: df.code,
            name: df.name,
            location: df.location,
            department: df.department || null,
            temperature_info: df.temperature_info || null,
            description: df.description || null,
            notes: df.notes || null,
          }),
        });
        createdF.push(res);
        setCommittedFridges([...createdF]);
        done++;
        setGenProgress(Math.round((done / totalTasks) * 90) + 5);
      }

      // Fetch live 3D model for preview
      if (createdF.length > 0) {
        const ov = await apiRequest<Fridge3D[]>("/storage/overview-3d");
        setPreviewFridge3D(ov[0] || null);
      }

      // Clear plaintext draft passwords from memory immediately after creation
      setDraftUsers((prev) => prev.map((u) => ({ ...u, password: "" })));
      setGenProgress(100);
      setGenLog((l) => [...l, "Storage generation complete — all database transactions committed."]);
      showToast("Storage hierarchy generated successfully");
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Generation interrupted");
    } finally {
      setGenerating(false);
    }
  };

  const finishWizard = () => {
    setSetupInProgress(false);
    navigate("/", { replace: true });
  };

  const totalUnits = committedFridges.reduce((s, f) => s + f.stats.total_units, 0);
  const totalTrays = committedFridges.reduce((s, f) => s + f.stats.total_trays, 0);
  const totalBoxes = committedFridges.reduce((s, f) => s + f.stats.total_boxes, 0);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F7F9FC]">
      {/* Left Rail: 8-Stage Progress + Live Three.js 3D Preview */}
      <aside className="lg:w-[370px] xl:w-[400px] shrink-0 bg-[#142338] text-white p-6 sm:p-7 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D9488] text-white">
              <Snowflake className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight leading-tight">LabVault</h1>
              <p className="text-xs text-slate-400">Enterprise Setup Wizard</p>
            </div>
          </div>

          <ol className="mt-7 space-y-1.5">
            {STAGES.map((s) => {
              const done = stage > s.id;
              const active = stage === s.id;
              return (
                <li
                  key={s.id}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    active ? "bg-white/10 text-white" : done ? "text-emerald-300" : "text-slate-400"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold ${
                      done
                        ? "bg-emerald-500 text-white"
                        : active
                        ? "bg-[#0D9488] text-white"
                        : "bg-white/10 text-slate-400"
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" /> : s.id}
                  </span>
                  <span>{s.label}</span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Live Three.js 3D Blueprint / Generated Fridge */}
        <div className="mt-6 rounded-2xl border border-white/10 overflow-hidden bg-[#102035]">
          <div className="px-3.5 py-2 border-b border-white/10 text-[11px] font-medium text-slate-300 flex items-center justify-between">
            <span>{previewFridge3D ? `Live 3D · ${previewFridge3D.name}` : "3D Storage Blueprint"}</span>
            <span className="font-mono text-[10px] text-teal-300">5×5 × 4 × 4</span>
          </div>
          <div className="h-[220px]">
            <Freezer3DCanvas fridge={previewFridge3D} blueprint={!previewFridge3D} doorOpen compact />
          </div>
        </div>
      </aside>

      {/* Right Workspace */}
      <main className="flex-1 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-2xl">
          {/* STAGE 1: WELCOME */}
          {stage === 1 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-8 sm:p-10 shadow-sm space-y-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800">
                <Sparkles className="h-3.5 w-3.5" />
                Fresh Installation
              </span>
              <div>
                <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
                  Welcome to LabVault
                </h2>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  Let&apos;s set up your laboratory fridge and sample storage platform in a few guided steps. No default passwords or sample data are loaded.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-4">
                  <ShieldCheck className="h-5 w-5 text-[#0D9488] mb-2" />
                  <p className="font-semibold text-slate-900">Secure Admin</p>
                  <p className="text-slate-500 mt-0.5">Locked on the backend after setup.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-4">
                  <UserPlus className="h-5 w-5 text-blue-600 mb-2" />
                  <p className="font-semibold text-slate-900">Team Roles</p>
                  <p className="text-slate-500 mt-0.5">Admin, Member, Lab Personnel &amp; Viewer.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-4">
                  <Layers className="h-5 w-5 text-[#142338] mb-2" />
                  <p className="font-semibold text-slate-900">3D Hierarchy</p>
                  <p className="text-slate-500 mt-0.5">Auto-builds 25 units, 100 trays &amp; 400 boxes.</p>
                </div>
              </div>
              <button
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Begin Setup <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* STAGE 2: FIRST ADMINISTRATOR */}
          {stage === 2 && (
            <form
              onSubmit={submitAdmin}
              className="rounded-2xl border border-slate-200/80 bg-white p-7 sm:p-8 shadow-sm space-y-5"
            >
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Create First Administrator</h2>
                <p className="text-sm text-slate-500 mt-1">
                  This locks initial registration on the server so no one else can create an admin account publicly.
                </p>
              </div>
              {adminErr && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {adminErr}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                  <input required value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Dr. Elena Park" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Username *</label>
                  <input required value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} placeholder="admin" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email Address *</label>
                  <input type="email" required value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@yourlab.org" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Password * (min 8 chars)</label>
                  <div className="relative">
                    <input
                      type={showAdminPw ? "text" : "password"}
                      required
                      minLength={8}
              maxLength={72}
                      value={adminPw}
                      onChange={(e) => setAdminPw(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 pl-3 pr-9 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password visibility"
                    >
                      {showAdminPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {adminPw && (
                    <div className="mt-2 space-y-1">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map((i) => (
                          <span
                            key={i}
                            className={`h-1 flex-1 rounded-full ${i <= pwMeter.score ? pwMeter.color : "bg-slate-200"}`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500">Strength: {pwMeter.label}</p>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Confirm Password *</label>
                  <input
                    type={showAdminPw ? "text" : "password"}
                    required
                    minLength={8}
              maxLength={72}
                    value={adminConfirmPw}
                    onChange={(e) => setAdminConfirmPw(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setStage(1)} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
                <button type="submit" disabled={adminBusy} className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60">
                  {adminBusy ? "Creating..." : "Create Administrator"} <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* STAGE 3: LABORATORY CONFIGURATION */}
          {stage === 3 && (
            <form
              onSubmit={submitLab}
              className="rounded-2xl border border-slate-200/80 bg-white p-7 sm:p-8 shadow-sm space-y-5"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 mb-1">
                  <Building2 className="h-3.5 w-3.5" /> Signed in as {user?.full_name}
                </span>
                <h2 className="text-xl font-semibold text-slate-900">Configure Laboratory</h2>
                <p className="text-sm text-slate-500 mt-1">
                  These details appear on labels, reports, and the dashboard. Editable later in Settings.
                </p>
              </div>
              {labErr && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{labErr}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Laboratory Name *</label>
                  <input required value={labName} onChange={(e) => setLabName(e.target.value)} placeholder="Molecular Research Lab" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lab Code *</label>
                  <input required value={labCode} onChange={(e) => setLabCode(e.target.value.toUpperCase())} placeholder="MRL-01" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Genomics" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Institution</label>
                  <input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Institute of Biomedical Sciences" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Physical Location</label>
                  <input value={physicalLocation} onChange={(e) => setPhysicalLocation(e.target.value)} placeholder="Building B, Floor 2, Room 204" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Contact Email</label>
                  <input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="ops@yourlab.org" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description (optional)</label>
                  <textarea rows={2} value={labDesc} onChange={(e) => setLabDesc(e.target.value)} placeholder="Primary cold storage facility..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button type="submit" disabled={labBusy} className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60">
                  {labBusy ? "Saving..." : "Save & Continue"} <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* STAGE 4: CREATE USERS */}
          {stage === 4 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-7 sm:p-8 shadow-sm space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Create Laboratory Users</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Stage accounts for your team. Passwords are encrypted and never shown after creation. You can also skip and add users later.
                </p>
              </div>

              <form onSubmit={saveDraftUser} className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-4 space-y-3">
                {uErr && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{uErr}</div>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input required value={uName} onChange={(e) => setUName(e.target.value)} placeholder="Full Name *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                  <input required value={uUsername} onChange={(e) => setUUsername(e.target.value)} placeholder="Username *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono" />
                  <input type="email" required value={uEmail} onChange={(e) => setUEmail(e.target.value)} placeholder="Email *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                  <select value={uRole} onChange={(e) => setURole(e.target.value as UserRole)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="LAB_USER">LAB_USER — Lab Personnel</option>
                    <option value="MEMBER">MEMBER — Member</option>
                    <option value="VIEWER">VIEWER — Viewer (Read-only)</option>
                    <option value="ADMIN">ADMIN — Administrator</option>
                  </select>
                  <div className="relative">
                    <input
                      type={showUPw ? "text" : "password"}
                      required
                      minLength={8}
              maxLength={72}
                      value={uPw}
                      onChange={(e) => setUPw(e.target.value)}
                      placeholder="Temporary password (min 8) *"
                      className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                      aria-label="Toggle password"
                    >
                      {showUPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 px-1">
                    <input type="checkbox" checked={uActive} onChange={(e) => setUActive(e.target.checked)} className="rounded border-slate-300 text-teal-600" />
                    Account active immediately
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">{ROLE_DESCRIPTIONS[uRole]}</p>
                <div className="flex gap-2">
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#142338] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e324f]">
                    <Plus className="h-3.5 w-3.5" /> {editingUserId ? "Update User" : "Add User"}
                  </button>
                  {editingUserId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUserId(null);
                        setUName(""); setUUsername(""); setUEmail(""); setUPw("");
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 px-2"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>

              {draftUsers.length > 0 && (
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {draftUsers.map((du) => (
                    <div key={du.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900">{du.full_name}</span>
                        <span className="ml-2 font-mono text-xs text-slate-500">@{du.username}</span>
                        <span className="ml-2 text-xs text-slate-400">{du.is_active ? "Active" : "Inactive"}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <RoleBadge role={du.role} />
                        <button onClick={() => editDraftUser(du)} className="p-1 text-slate-400 hover:text-slate-700" title="Edit">
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => setDraftUsers((p) => p.filter((x) => x.id !== du.id))} className="p-1 text-slate-400 hover:text-red-600" title="Remove">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setStage(3)} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
                <button type="button" onClick={() => setStage(5)} className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E]">
                  {draftUsers.length === 0 ? "Skip for Now" : "Next: Register Fridges"} <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STAGE 5: REGISTER FRIDGES */}
          {stage === 5 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-7 sm:p-8 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">Register Fridges</h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Each fridge automatically receives 25 units, 100 trays &amp; 400 boxes (no maximum limit).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addPresetFridges}
                  className="rounded-lg border border-dashed border-teal-400 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50"
                >
                  + Add 3 Standard Fridges (F01–F03)
                </button>
              </div>

              <form onSubmit={addDraftFridge} className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-4 space-y-3">
                {fErr && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{fErr}</div>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input required value={fCode} onChange={(e) => setFCode(e.target.value.toUpperCase())} placeholder="Fridge ID (e.g. F01) *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono" />
                  <input required value={fName} onChange={(e) => setFName(e.target.value)} placeholder="Fridge Name *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                  <input required value={fLocation} onChange={(e) => setFLocation(e.target.value)} placeholder="Physical Location *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                  <input value={fDept} onChange={(e) => setFDept(e.target.value)} placeholder="Department / Lab" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                  <input value={fTemp} onChange={(e) => setFTemp(e.target.value)} placeholder="Temp Reference (e.g. -80°C)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                  <input value={fDesc} onChange={(e) => setFDesc(e.target.value)} placeholder="Description (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#142338] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e324f]">
                  <Plus className="h-3.5 w-3.5" /> Add Fridge to Queue
                </button>
              </form>

              {draftFridges.length > 0 && (
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {draftFridges.map((df) => (
                    <div key={df.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-bold text-teal-700 mr-2">{df.code}</span>
                        <span className="font-medium text-slate-900">{df.name}</span>
                        <span className="ml-2 text-xs text-slate-500">{df.location}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-medium text-slate-500">400 boxes</span>
                        <button onClick={() => setDraftFridges((p) => p.filter((x) => x.id !== df.id))} className="p-1 text-slate-400 hover:text-red-600" title="Remove">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setStage(4)} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStage(6);
                    void runGeneration();
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E]"
                >
                  Generate Storage Structure <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STAGE 6: AUTOMATIC STORAGE GENERATION */}
          {stage === 6 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Generating Storage Structure</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Creating accounts and generating the 5×5 unit, 4-tray, 4-box hierarchy in atomic database transactions.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs font-medium text-slate-600">
                  <span>{generating ? "Building hierarchy..." : genError ? "Generation paused" : "Complete"}</span>
                  <span className="tabular-nums">{genProgress}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${genError ? "bg-red-500" : "bg-[#0D9488]"}`}
                    style={{ width: `${genProgress}%` }}
                  />
                </div>
              </div>

              {genError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {genError}
                </div>
              )}

              <div className="rounded-xl bg-[#142338] text-slate-200 p-4 font-mono text-xs space-y-1.5 max-h-48 overflow-y-auto">
                {genLog.length === 0 ? (
                  <p className="text-slate-400">Initializing transactions...</p>
                ) : (
                  genLog.map((line, i) => (
                    <p key={i} className="text-teal-200">✓ {line}</p>
                  ))
                )}
              </div>

              <div className="flex justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => setStage(5)}
                  className="text-xs font-medium text-slate-600 disabled:opacity-40"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => setStage(7)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
                >
                  Review Configuration <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STAGE 7: REVIEW */}
          {stage === 7 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Review Configuration</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Everything below has been persisted in PostgreSQL. All boxes start in EMPTY status.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 py-3.5 px-2">
                  <p className="text-xl font-semibold text-slate-900 tabular-nums">{1 + committedUsers.length}</p>
                  <p className="text-[11px] text-slate-500">Users</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 py-3.5 px-2">
                  <p className="text-xl font-semibold text-slate-900 tabular-nums">{committedFridges.length}</p>
                  <p className="text-[11px] text-slate-500">Fridges</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 py-3.5 px-2">
                  <p className="text-xl font-semibold text-slate-900 tabular-nums">{totalUnits} / {totalTrays}</p>
                  <p className="text-[11px] text-slate-500">Units / Trays</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 py-3.5 px-2">
                  <p className="text-xl font-semibold text-teal-700 tabular-nums">{totalBoxes.toLocaleString()}</p>
                  <p className="text-[11px] text-slate-500">Empty Boxes</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-2 bg-slate-50/60">
                <p><span className="font-semibold text-slate-700">Laboratory:</span> {labName || "My Laboratory"} ({labCode})</p>
                <p><span className="font-semibold text-slate-700">Administrator:</span> {user?.full_name} (@{user?.username})</p>
                {department && <p><span className="font-semibold text-slate-700">Department:</span> {department}</p>}
                {institution && <p><span className="font-semibold text-slate-700">Institution:</span> {institution}</p>}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  onClick={() => setStage(8)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E]"
                >
                  Complete Setup <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STAGE 8: COMPLETE */}
          {stage === 8 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-10 shadow-sm text-center space-y-6">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                <Check className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                  LabVault is ready for your laboratory
                </h2>
                <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
                  Your live dashboard includes an interactive 3D storage preview on the right, plus the full 3D Storage Explorer for drilling into every unit, tray, and box.
                </p>
              </div>
              <button
                onClick={finishWizard}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-7 py-3 text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Open Dashboard <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
