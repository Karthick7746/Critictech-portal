import { useEffect, useState } from "react";
import {
  LogOut,
  Clock,
  FolderKanban,
  CheckSquare,
  CalendarPlus,
  Plus,
  Download,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import apiClient from "../api/client";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const PRIORITY_STYLES = {
  CRITICAL: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  HIGH: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  MEDIUM: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  LOW: "bg-slate-700/60 text-slate-300 border-slate-600/50",
};

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const isStaffOrAdmin = ["ADMIN", "MANAGER"].includes(
    String(user?.role || "").toUpperCase()
  );

  const [projects, setProjects] = useState([]);
  const [banner, setBanner] = useState("");
  const [tasks, setTasks] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [workLogs, setWorkLogs] = useState([]);
  const [workLogTaskId, setWorkLogTaskId] = useState("");
  const [workLogDate, setWorkLogDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [workLogHours, setWorkLogHours] = useState("1.00");
  const [workLogSummary, setWorkLogSummary] = useState("");
  const [workLogBlockers, setWorkLogBlockers] = useState("");

  const [projectName, setProjectName] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [projectDesc, setProjectDesc] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskProjectId, setTaskProjectId] = useState("");
  const [taskPriority, setTaskPriority] = useState("MEDIUM");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [users, setUsers] = useState([]);
  const [taskAssigneeId, setTaskAssigneeId] = useState("");

  const [adminUsers, setAdminUsers] = useState([]);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState("EMPLOYEE");

  const [leaveType, setLeaveType] = useState("SICK");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");

  const [statusMsg, setStatusMsg] = useState("");
  const [exportingKey, setExportingKey] = useState("");

  const parseJwtUserId = () => {
    try {
      const token =
        localStorage.getItem("access_token") ||
        localStorage.getItem("access") ||
        localStorage.getItem("token") ||
        "";
      const part = token.split(".")[1];
      if (!part) return null;
      const decoded = JSON.parse(
        atob(part.replace(/-/g, "+").replace(/_/g, "/"))
      );
      return decoded.user_id || decoded.id || null;
    } catch (_) {
      return null;
    }
  };

  const handleLeaveAction = async (leaveId, action) => {
    setBanner("");
    const targetStatus = action === "approve" ? "APPROVED" : "REJECTED";
    const candidates = [
      {
        method: "post",
        url: `/worklogs/leaves/${leaveId}/review/`,
        data: { status: targetStatus, reviewer_comment: "" },
      },
      {
        method: "post",
        url: `/worklogs/leaves/${leaveId}/${action}/`,
        data: { status: targetStatus, reviewer_comment: "" },
      },
      {
        method: "patch",
        url: `/worklogs/leaves/${leaveId}/`,
        data: { status: targetStatus },
      },
      {
        method: "post",
        url: `/leaves/${leaveId}/review/`,
        data: { status: targetStatus, reviewer_comment: "" },
      },
      {
        method: "post",
        url: `/leaves/${leaveId}/${action}/`,
        data: { status: targetStatus },
      },
    ];
    for (const c of candidates) {
      try {
        await apiClient[c.method](c.url, c.data);
        setBanner(`Leave request ${targetStatus.toLowerCase()}.`);
        await loadAll();
        return;
      } catch (err) {
        if (
          err?.response?.status &&
          ![404, 405].includes(err.response.status)
        ) {
          const msg = err?.response?.data
            ? JSON.stringify(err.response.data)
            : err.message;
          setBanner(msg);
          return;
        }
      }
    }
    setBanner(
      "Could not update leave status. Check backend leave approval endpoint."
    );
  };

  const handleAddWorkLog = async (e) => {
    e.preventDefault();
    setBanner("");
    if (!workLogSummary.trim()) {
      setBanner("Please enter a work log summary.");
      return;
    }
    try {
      await apiClient.post("/projects/worklogs/", {
        task: workLogTaskId ? Number(workLogTaskId) : null,
        date: workLogDate || new Date().toISOString().slice(0, 10),
        hours_spent: Number(workLogHours || 0),
        summary: workLogSummary.trim(),
        blockers: workLogBlockers.trim(),
      });
      setWorkLogSummary("");
      setWorkLogBlockers("");
      setBanner("Daily work log saved.");
      await loadAll();
    } catch (err) {
      const msg = err?.response?.data
        ? JSON.stringify(err.response.data)
        : err.message;
      setBanner(msg || "Could not save daily work log.");
    }
  };

  const handleDownloadReport = async (reportType, fmt) => {
    const key = `${reportType}-${fmt}`;
    setExportingKey(key);
    setStatusMsg("");
    try {
      const res = await apiClient.get("/worklogs/reports/export/", {
        params: { type: reportType, format: fmt },
        responseType: "blob",
      });
      const ext = fmt === "xlsx" ? "xlsx" : "csv";
      const blob = new Blob([res.data], {
        type:
          res.headers?.["content-type"] ||
          (fmt === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "text/csv;charset=utf-8"),
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `${reportType}_report.${ext}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setStatusMsg(`Downloaded ${reportType}_report.${ext}`);
    } catch (err) {
      setStatusMsg(
        err?.response?.data?.detail || `Failed to export ${reportType} report.`
      );
    } finally {
      setExportingKey("");
    }
  };

  const handleCreateAdminUser = async (e) => {
    e.preventDefault();
    if (!newUserName.trim()) {
      setStatusMsg("Enter a username to create a user.");
      return;
    }
    setStatusMsg("");
    try {
      await apiClient.post("/worklogs/admin/users/", {
        username: newUserName.trim(),
        email: newUserEmail.trim(),
        password: newUserPassword || "CriticTech@123",
        role: newUserRole,
      });
      setNewUserName("");
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserRole("EMPLOYEE");
      setStatusMsg("User account created.");
      await loadAll();
    } catch (err) {
      const d = err?.response?.data;
      setStatusMsg(
        typeof d === "string"
          ? d
          : d?.detail || (d && JSON.stringify(d)) || "Could not create user."
      );
    }
  };

  const handleUpdateUserRole = async (userId, nextRole) => {
    setStatusMsg("");
    try {
      await apiClient.patch(`/worklogs/admin/users/${userId}/`, {
        role: nextRole,
      });
      setStatusMsg("User role updated.");
      await loadAll();
    } catch (err) {
      setStatusMsg(err?.response?.data?.detail || "Could not update user role.");
    }
  };

  const loadAll = async () => {
    const results = await Promise.allSettled([
      apiClient.get("/projects/"),
      apiClient.get("/projects/tasks/"),
      apiClient.get("/worklogs/leaves/"),
      apiClient.get("/projects/worklogs/"),
      apiClient.get("/worklogs/admin/users/"),
    ]);

    let adminList = [];
    if (results[4]?.status === "fulfilled") {
      const rawAdmin = results[4].value?.data?.results ?? results[4].value?.data;
      if (Array.isArray(rawAdmin)) {
        adminList = rawAdmin;
        setAdminUsers(rawAdmin);
      }
    }

    try {
      let userList = adminList;
      if (userList.length === 0) {
        for (const ep of ["/auth/users/"]) {
          try {
            const uRes = await apiClient.get(ep);
            const rawU = uRes.data?.results ?? uRes.data;
            if (Array.isArray(rawU) && rawU.length > 0) {
              userList = rawU;
              break;
            }
          } catch (_) {}
        }
      }
      if (userList.length === 0) {
        for (const meEp of [
          "/accounts/me/",
          "/accounts/profile/",
          "/auth/me/",
          "/users/me/",
        ]) {
          try {
            const meRes = await apiClient.get(meEp);
            if (meRes.data?.id) {
              userList = [meRes.data];
              break;
            }
          } catch (_) {}
        }
      }
      const fallbackId = parseJwtUserId();
      if (userList.length === 0 && fallbackId) {
        userList = [{ id: Number(fallbackId), username: `User #${fallbackId}` }];
      }
      setUsers(userList);
      if (userList.length > 0) {
        setTaskAssigneeId((prev) => prev || String(userList[0].id));
      }
    } catch (_) {}

    if (results[0].status === "fulfilled") {
      const list = results[0].value.data.results ?? results[0].value.data;
      setProjects(Array.isArray(list) ? list : []);
      if (Array.isArray(list) && list.length > 0 && !taskProjectId) {
        setTaskProjectId(String(list[0].id));
      }
    }
    if (results[1].status === "fulfilled") {
      const raw = results[1].value.data;
      const list = raw?.results ?? raw?.tasks ?? raw;
      setTasks(Array.isArray(list) ? list : []);
    } else {
      try {
        const alt = await apiClient.get("/tasks/");
        const raw = alt.data;
        const list = raw?.results ?? raw?.tasks ?? raw;
        setTasks(Array.isArray(list) ? list : []);
      } catch (_) {}
    }
    if (results[2].status === "fulfilled") {
      const list = results[2].value.data.results ?? results[2].value.data;
      setLeaves(Array.isArray(list) ? list : []);
    }
    if (results[3]?.status === "fulfilled") {
      const rawLogs = results[3].value?.data?.results ?? results[3].value?.data;
      setWorkLogs(Array.isArray(rawLogs) ? rawLogs : []);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAttendance = async (type) => {
    setStatusMsg("");
    try {
      const endpoint =
        type === "in"
          ? "/worklogs/attendance/check-in/"
          : "/worklogs/attendance/check-out/";
      await apiClient.post(endpoint, {});
      setStatusMsg(
        type === "in"
          ? "Checked in successfully."
          : "Checked out successfully."
      );
    } catch (err) {
      setStatusMsg(
        err.response?.data?.detail || "Attendance update failed."
      );
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!projectName.trim()) return;
    setStatusMsg("");
    const cleanName = projectName.trim();
    const generatedCode =
      projectCode.trim().toUpperCase() ||
      `PRJ-${
        cleanName
          .replace(/[^a-zA-Z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .toUpperCase()
          .slice(0, 8) || "GEN"
      }-${Math.floor(100 + Math.random() * 900)}`;

    const payload = {
      name: cleanName,
      title: cleanName,
      code: generatedCode,
      description: projectDesc.trim(),
    };
    try {
      await apiClient.post("/projects/", payload);
      setProjectName("");
      setProjectCode("");
      setProjectDesc("");
      setStatusMsg(`Project created (${generatedCode}).`);
      await loadAll();
    } catch (err) {
      const data = err.response?.data;
      const msg =
        typeof data === "string"
          ? data
          : data?.detail ||
            (data && JSON.stringify(data)) ||
            err.message ||
            "Could not create project.";
      setStatusMsg(msg);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      setStatusMsg("Enter a task title first.");
      return;
    }
    if (!taskProjectId) {
      setStatusMsg("Select a project first.");
      return;
    }
    setStatusMsg("");
    const payload = {
      title: taskTitle.trim(),
      name: taskTitle.trim(),
      project: Number(taskProjectId),
      project_id: Number(taskProjectId),
      assigned_to: Number(taskAssigneeId || parseJwtUserId() || 2),
      status: "TODO",
      priority: taskPriority,
      due_date: taskDueDate || null,
    };

    try {
      await apiClient.post("/projects/tasks/", payload);
      setTaskTitle("");
      setTaskDueDate("");
      setStatusMsg("Task added successfully.");
      await loadAll();
    } catch (err) {
      if (err.response?.status === 404) {
        try {
          await apiClient.post("/tasks/", payload);
          setTaskTitle("");
          setTaskDueDate("");
          setStatusMsg("Task added successfully.");
          await loadAll();
          return;
        } catch (err2) {
          const d2 = err2.response?.data;
          setStatusMsg(
            typeof d2 === "string"
              ? d2
              : d2?.detail ||
                  (d2 && JSON.stringify(d2)) ||
                  err2.message ||
                  "Could not create task."
          );
          return;
        }
      }
      const data = err.response?.data;
      setStatusMsg(
        typeof data === "string"
          ? data
          : data?.detail ||
              (data && JSON.stringify(data)) ||
              err.message ||
              "Could not create task."
      );
    }
  };

  const handleTaskStatus = async (taskId, nextStatus) => {
    setStatusMsg("");
    try {
      await apiClient.patch(`/projects/tasks/${taskId}/`, { status: nextStatus });
      await loadAll();
    } catch (err) {
      setStatusMsg(err.response?.data?.detail || "Could not update task.");
    }
  };

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    if (!leaveStart || !leaveEnd) return;
    setStatusMsg("");
    const reasonText = leaveReason.trim() || "General leave";
    const candidates = [
      leaveType,
      leaveType.toLowerCase(),
      leaveType === "SICK" ? "MEDICAL" : leaveType,
      leaveType === "CASUAL" ? "PERSONAL" : leaveType,
    ];
    const uniqueTypes = [...new Set(candidates)];

    let lastErr = null;
    for (const candidateType of uniqueTypes) {
      try {
        await apiClient.post("/worklogs/leaves/", {
          leave_type: candidateType,
          start_date: leaveStart,
          end_date: leaveEnd,
          from_date: leaveStart,
          to_date: leaveEnd,
          reason: reasonText,
        });
        setLeaveReason("");
        setLeaveStart("");
        setLeaveEnd("");
        setStatusMsg(`Leave request submitted (${candidateType}).`);
        await loadAll();
        return;
      } catch (err) {
        lastErr = err;
        const raw = JSON.stringify(err.response?.data || "");
        if (!raw.toLowerCase().includes("leave_type")) {
          break;
        }
      }
    }

    const data = lastErr?.response?.data;
    setStatusMsg(
      typeof data === "string"
        ? data
        : data?.detail ||
            (data && JSON.stringify(data)) ||
            lastErr?.message ||
            "Could not submit leave."
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">CriticTech Solutions</h1>
          <p className="text-xs text-slate-400">
            Signed in as{" "}
            <span className="text-slate-200 font-medium">{user?.username}</span>{" "}
            - Role:{" "}
            <span className="text-indigo-400 font-semibold">{user?.role}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleAttendance("in")}
            className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" /> Check In
          </button>
          <button
            onClick={() => handleAttendance("out")}
            className="px-3.5 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" /> Check Out
          </button>
          <button
            type="button"
            disabled={exportingKey === "attendance-csv"}
            onClick={() => handleDownloadReport("attendance", "csv")}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-indigo-400" /> Attendance CSV
          </button>
          <button
            type="button"
            disabled={exportingKey === "attendance-xlsx"}
            onClick={() => handleDownloadReport("attendance", "xlsx")}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" /> Attendance XLSX
          </button>
          <button
            type="button"
            disabled={exportingKey === "leaves-csv"}
            onClick={() => handleDownloadReport("leaves", "csv")}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" /> Leaves CSV
          </button>
          <button
            type="button"
            disabled={exportingKey === "leaves-xlsx"}
            onClick={() => handleDownloadReport("leaves", "xlsx")}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" /> Leaves XLSX
          </button>
          <button
            onClick={logout}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {banner && (
          <div className="mb-4 px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center justify-between">
            <span>{banner}</span>
            <button
              type="button"
              onClick={() => setBanner("")}
              className="text-slate-400 hover:text-white ml-3"
            >
              ×
            </button>
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/40 text-indigo-200 text-sm">
            {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400">Projects</p>
              <p className="text-2xl font-bold mt-1">{projects.length}</p>
            </div>
            <FolderKanban className="w-7 h-7 text-indigo-400" />
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400">Tasks</p>
              <p className="text-2xl font-bold mt-1">{tasks.length}</p>
            </div>
            <CheckSquare className="w-7 h-7 text-emerald-400" />
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400">Leave Requests</p>
              <p className="text-2xl font-bold mt-1">{leaves.length}</p>
            </div>
            <CalendarPlus className="w-7 h-7 text-amber-400" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h2 className="font-semibold text-base">Projects</h2>
            <form onSubmit={handleCreateProject} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="New project name"
                  className="sm:col-span-2 w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                />
                <input
                  type="text"
                  value={projectCode}
                  onChange={(e) => setProjectCode(e.target.value)}
                  placeholder="Code (e.g. PRJ-01)"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                />
              </div>
              <input
                type="text"
                value={projectDesc}
                onChange={(e) => setProjectDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Project
              </button>
            </form>

            <div className="divide-y divide-slate-800 max-h-60 overflow-y-auto">
              {projects.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">No projects yet.</p>
              ) : (
                projects.map((p) => (
                  <div key={p.id} className="py-2.5">
                    <p className="text-sm font-medium">{p.name}</p>
                    {p.description && (
                      <p className="text-xs text-slate-400">{p.description}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h2 className="font-semibold text-base">Tasks</h2>
            <form onSubmit={handleCreateTask} className="space-y-2.5">
              <div className="flex flex-wrap gap-2">
                <select
                  value={taskAssigneeId}
                  onChange={(e) => setTaskAssigneeId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                >
                  {users.length > 0 ? (
                    users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.username || u.email || `User #${u.id}`}
                      </option>
                    ))
                  ) : (
                    <option value="2">Arjun</option>
                  )}
                </select>
                <select
                  value={taskProjectId}
                  onChange={(e) => setTaskProjectId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                >
                  {projects.length === 0 ? (
                    <option value="">Create a project first</option>
                  ) : (
                    projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))
                  )}
                </select>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="New task title"
                  className="flex-1 min-w-40 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-medium cursor-pointer"
                >
                  Add Task
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-800 max-h-60 overflow-y-auto">
              {tasks.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">No tasks yet.</p>
              ) : (
                tasks.map((t) => {
                  const prio = String(t.priority || "MEDIUM").toUpperCase();
                  const badgeClass =
                    PRIORITY_STYLES[prio] || PRIORITY_STYLES.MEDIUM;
                  return (
                    <div
                      key={t.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm">{t.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${badgeClass}`}
                          >
                            {prio}
                          </span>
                        </div>
                        {t.due_date ? (
                          <p className="text-[11px] text-slate-400">
                            Due: {t.due_date}
                          </p>
                        ) : null}
                      </div>
                      <select
                        value={t.status || "TODO"}
                        onChange={(e) => handleTaskStatus(t.id, e.target.value)}
                        className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs"
                      >
                        <option value="TODO">TODO</option>
                        <option value="IN_PROGRESS">IN_PROGRESS</option>
                        <option value="DONE">DONE</option>
                      </select>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <h2 className="font-semibold text-base">Leave Requests</h2>
          <form
            onSubmit={handleCreateLeave}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
            >
              <option value="SICK">SICK</option>
              <option value="CASUAL">CASUAL</option>
              <option value="ANNUAL">ANNUAL</option>
              <option value="MATERNITY">MATERNITY</option>
              <option value="PATERNITY">PATERNITY</option>
              <option value="UNPAID">UNPAID</option>
            </select>
            <input
              type="date"
              value={leaveStart}
              onChange={(e) => setLeaveStart(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
            />
            <input
              type="date"
              value={leaveEnd}
              onChange={(e) => setLeaveEnd(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
            />
            <input
              type="text"
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Reason"
              className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-medium cursor-pointer"
            >
              Request Leave
            </button>
          </form>

          <div className="divide-y divide-slate-800">
            {leaves.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">No leave requests.</p>
            ) : (
              leaves.map((lv) => (
                <div
                  key={lv.id}
                  className="py-2 flex items-center justify-between text-xs"
                >
                  <span>
                    {lv.start_date} → {lv.end_date} ({lv.reason})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                      {lv.status || "PENDING"}
                    </span>
                    {String(lv?.status || "PENDING").toUpperCase() ===
                      "PENDING" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleLeaveAction(lv.id, "approve")}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLeaveAction(lv.id, "reject")}
                          className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base">Daily Work Logs</h2>
            <span className="text-xs text-slate-400">
              {workLogs.length} entries
            </span>
          </div>

          <form onSubmit={handleAddWorkLog} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={workLogTaskId}
                onChange={(e) => setWorkLogTaskId(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
              >
                <option value="">General (No Task)</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={workLogDate}
                onChange={(e) => setWorkLogDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
              />

              <input
                type="number"
                step="0.25"
                min="0"
                max="99.99"
                value={workLogHours}
                onChange={(e) => setWorkLogHours(e.target.value)}
                placeholder="Hours (e.g. 2.5)"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
              />
            </div>

            <input
              type="text"
              value={workLogSummary}
              onChange={(e) => setWorkLogSummary(e.target.value)}
              placeholder="What did you work on today? (required)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            />

            <input
              type="text"
              value={workLogBlockers}
              onChange={(e) => setWorkLogBlockers(e.target.value)}
              placeholder="Blockers (optional)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            />

            <button
              type="submit"
              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
            >
              + Add Work Log
            </button>
          </form>

          <div className="divide-y divide-slate-800">
            {workLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                No daily work logs yet.
              </p>
            ) : (
              workLogs.map((log) => (
                <div key={log.id} className="py-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-100">
                      {log.date} · {log.employee_username || "user"}
                      {log.task_title ? ` · ${log.task_title}` : ""}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300">
                      {log.hours_spent}h
                    </span>
                  </div>
                  <p className="text-slate-300">{log.summary}</p>
                  {log.blockers ? (
                    <p className="text-[11px] text-amber-300/90">
                      Blocker: {log.blockers}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>

        {isStaffOrAdmin && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-400" /> User & Role
                Management
              </h2>
              <span className="text-xs text-slate-400">
                {adminUsers.length} users
              </span>
            </div>

            <form
              onSubmit={handleCreateAdminUser}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2.5"
            >
              <input
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Username"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
              />
              <input
                type="email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="Email (optional)"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
              />
              <input
                type="password"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Password (default CriticTech@123)"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
              >
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="MANAGER">MANAGER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium cursor-pointer"
              >
                + Create User
              </button>
            </form>

            <div className="divide-y divide-slate-800 max-h-60 overflow-y-auto">
              {adminUsers.map((u) => (
                <div
                  key={u.id}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-medium text-slate-100">
                      {u.username}
                    </span>
                    {u.email ? (
                      <span className="text-slate-400 ml-2">{u.email}</span>
                    ) : null}
                  </div>
                  <select
                    value={String(u.role || "EMPLOYEE").toUpperCase()}
                    onChange={(e) => handleUpdateUserRole(u.id, e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs"
                  >
                    <option value="EMPLOYEE">EMPLOYEE</option>
                    <option value="MANAGER">MANAGER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <h2 className="text-sm font-semibold text-slate-200 mb-3">
              Overview Counts
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    { name: "Projects", count: projects.length },
                    { name: "Tasks", count: tasks.length },
                    { name: "Leaves", count: leaves.length },
                  ]}
                >
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#1e293b",
                      color: "#f8fafc",
                    }}
                  />
                  <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <h2 className="text-sm font-semibold text-slate-200 mb-3">
              Task Status Breakdown
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[
                      {
                        name: "TODO",
                        value: tasks.filter((t) => t.status === "TODO").length,
                      },
                      {
                        name: "IN_PROGRESS",
                        value: tasks.filter((t) => t.status === "IN_PROGRESS")
                          .length,
                      },
                      {
                        name: "DONE",
                        value: tasks.filter((t) => t.status === "DONE").length,
                      },
                    ]}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={4}
                  >
                    <Cell fill="#f59e0b" />
                    <Cell fill="#38bdf8" />
                    <Cell fill="#22c55e" />
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#1e293b",
                      color: "#f8fafc",
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}