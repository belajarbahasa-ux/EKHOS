
const state = {
  currentPage: "dashboard",
  session: null,
  user: null,
  profile: null,
  profiles: [],
  projects: [],
  loading: false,
  booting: true,
  connectionError: "",
  projectModal: null,
  deleteProjectId: null,
  profileModal: null,
  profileCreateMode: false,
  deleteProfileId: null,
  tasks: [],
  taskModal: null,
  taskCreateMode: false,
  deleteTaskId: null,
  dataLoaded: { projects: false, profiles: false, tasks: false },
  dataRequests: { projects: null, profiles: null, tasks: null },
  routeLoading: false,
  darkMode: localStorage.getItem("ekh_ui_dark") === "true"
};

const navItems = [
  ["dashboard", "◫", "Dashboard"],
  ["projects", "▣", "Projects"],
  ["mission-board", "◎", "Mission Board"],
  ["command-center", "⌁", "Command Center"],
  ["tasks", "✓", "Tasks"],
  ["calendar", "▦", "Calendar"],
  ["documents", "▤", "Documents"],
  ["notifications", "◉", "Notifications"],
  ["team", "♙", "Team"],
  ["settings", "⚙", "Settings"]
];

const pageTitles = Object.fromEntries(navItems.map(([id, , label]) => [id, label]));

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function initials(name = "") {
  return name.split(" ").filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function statusBadge(status) {
  const classes = {
    Active: "badge-success",
    Active: "badge-success",
    Review: "badge-primary",
    Paused: "badge-warning",
    Paused: "badge-warning",
    Completed: "badge-neutral",
    Completed: "badge-neutral",
    Cancelled: "badge-danger",
    Dibatalkan: "badge-danger"
  };
  return classes[status] || "badge-neutral";
}

function formatDate(date) {
  if (!date) return "No date";
  return new Intl.DateTimeFormat("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(`${date}T00:00:00`));
}



async function ensureRouteData(page) {
  if (!state.session) return;

  const needs = {
    projects: ["dashboard", "projects", "tasks", "command-center"].includes(page),
    profiles: ["dashboard", "tasks", "team", "command-center"].includes(page),
    tasks: ["dashboard", "tasks"].includes(page)
  };

  const loaders = [];

  if (needs.projects && !state.dataLoaded.projects) {
    if (!state.dataRequests.projects) {
      state.dataRequests.projects = EKHStorage.getProjects()
        .then((projects) => {
          state.projects = projects;
          state.dataLoaded.projects = true;
        })
        .finally(() => {
          state.dataRequests.projects = null;
        });
    }
    loaders.push(state.dataRequests.projects);
  }

  if (needs.profiles && !state.dataLoaded.profiles) {
    if (!state.dataRequests.profiles) {
      state.dataRequests.profiles = EKHStorage.getProfiles()
        .then((profiles) => {
          state.profiles = profiles;
          state.dataLoaded.profiles = true;
        })
        .finally(() => {
          state.dataRequests.profiles = null;
        });
    }
    loaders.push(state.dataRequests.profiles);
  }

  if (needs.tasks && !state.dataLoaded.tasks) {
    if (!state.dataRequests.tasks) {
      state.dataRequests.tasks = EKHStorage.getTasks()
        .then((tasks) => {
          state.tasks = tasks;
          state.dataLoaded.tasks = true;
        })
        .finally(() => {
          state.dataRequests.tasks = null;
        });
    }
    loaders.push(state.dataRequests.tasks);
  }

  if (!loaders.length) return;

  state.routeLoading = true;
  document.body.classList.add("is-route-loading");

  try {
    await Promise.all(loaders);
  } catch (error) {
    console.error(error);
    state.connectionError = readableError(error);
  } finally {
    state.routeLoading = false;
    document.body.classList.remove("is-route-loading");
  }
}

function matchProfileFromInstruction(text) {
  const lowered = text.toLowerCase();
  return state.profiles.find((profile) =>
    lowered.includes(profile.display_name.toLowerCase())
  ) || null;
}

function matchProjectFromInstruction(text) {
  const lowered = text.toLowerCase();
  return state.projects.find((project) =>
    lowered.includes(project.name.toLowerCase())
  ) || null;
}

function inferDueDate(text) {
  const lowered = text.toLowerCase();
  const today = new Date();
  const toISO = (date) => date.toISOString().slice(0, 10);

  if (lowered.includes("today")) return toISO(today);

  if (lowered.includes("tomorrow")) {
    const date = new Date(today);
    date.setDate(date.getDate() + 1);
    return toISO(date);
  }

  if (lowered.includes("next week")) {
    const date = new Date(today);
    date.setDate(date.getDate() + 7);
    return toISO(date);
  }

  return "";
}

function createMiaTaskDraft(instruction) {
  const assignee = matchProfileFromInstruction(instruction);
  const project = matchProjectFromInstruction(instruction);
  const cleanedTitle = instruction
    .replace(/^ask mia to\s+/i, "")
    .replace(/^mia[,:\s-]*/i, "")
    .trim();

  return {
    title: cleanedTitle || "New task",
    description: instruction.trim(),
    expected_outcome: cleanedTitle
      ? `Complete the requested work: ${cleanedTitle}`
      : "",
    project_id: project?.id || "",
    assignee_profile_id: assignee?.id || "",
    reviewer_profile_id: state.profile?.id || "",
    status: "todo",
    priority: "medium",
    due_date: inferDueDate(instruction)
  };
}

function currentRole() {
  return state.profile?.access_role || "viewer";
}


function canManageTasks() {
  return ["owner", "admin", "manager"].includes(state.profile?.access_role);
}

function canDeleteTasks() {
  return ["owner", "admin"].includes(state.profile?.access_role);
}

const TASK_STATUS = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  completed: "Completed",
  blocked: "Blocked",
  cancelled: "Cancelled"
};

const TASK_PRIORITY = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low"
};

function taskStatusLabel(value) {
  return TASK_STATUS[value] || value || "—";
}

function taskPriorityLabel(value) {
  return TASK_PRIORITY[value] || value || "—";
}

function profileName(profileId) {
  return state.profiles.find((profile) => profile.id === profileId)?.display_name || "Unassigned";
}

function projectName(projectId) {
  return state.projects.find((project) => project.id === projectId)?.name || "No project";
}

function taskDueLabel(dueDate) {
  if (!dueDate) return "No due date";
  const date = new Date(`${dueDate}T00:00:00`);
  return date.toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" });
}

function canManageProfiles() {
  return ["owner", "admin"].includes(currentRole());
}

function canDeleteProjects() {
  return ["owner", "admin"].includes(currentRole());
}

function canEditProjects() {
  return ["owner", "admin", "manager"].includes(currentRole());
}

function roleLabel(role) {
  const labels = {
    owner: "Owner",
    admin: "Administrator",
    manager: "Manager",
    member: "Member",
    reviewer: "Reviewer",
    viewer: "Viewer"
  };
  return labels[role] || role;
}

function accountBadge(status) {
  const classes = {
    active: "badge-success",
    pending: "badge-warning",
    suspended: "badge-danger",
    inactive: "badge-neutral"
  };
  return classes[status] || "badge-neutral";
}

function loginView() {
  return `
    <main class="login-shell galaxy-bg">
      <div class="galaxy-starfield"></div>
      <section class="login-hero">
        <div class="brand-lockup">
          <div class="brand-mark">EKH</div>
          <div class="brand-name">English Kids Hub OS</div>
        </div>
        <div class="login-copy">
          <span class="eyebrow">Purple Galaxy Workspace</span>
          <h1>Centralised operations for projects, tasks and team coordination.</h1>
          <p>Manage projects, tasks, team profiles and operational workflows in one secure workspace.</p>
          <div class="hero-points">
            <div class="hero-point"><span>✓</span><span>Supabase Authentication</span></div>
            <div class="hero-point"><span>✓</span><span>Projects CRUD melalui PostgreSQL</span></div>
            <div class="hero-point"><span>✓</span><span>Profiles dan Role-Based Access</span></div>
          </div>
        </div>
        <img loading="eager" decoding="async" class="login-character" src="assets/characters/aiden-lily-celebration.webp" alt="Aiden dan Lily meraikan kejayaan">
      </section>
      <section class="login-panel">
        <div class="login-card galaxy-panel">
          <div class="brand-lockup" style="margin-bottom:28px">
            <div class="brand-mark">EKH</div>
            <div class="brand-name">EKH OS Cloud</div>
          </div>
          <span class="eyebrow">Secure Team Login</span>
          <h2>Welcome back</h2>
          <p>Use the email address and password registered in Supabase Authentication.</p>
          ${state.connectionError ? `<div class="connection-error">${escapeHtml(state.connectionError)}</div>` : ""}
          <form id="loginForm">
            <div class="form-group"><label for="email">Email</label><input class="input" id="email" type="email" autocomplete="email" required></div>
            <div class="form-group"><label for="password">Password</label><input class="input" id="password" type="password" autocomplete="current-password" minlength="6" required></div>
            <button class="btn btn-primary btn-block" id="loginButton" type="submit">Sign In to Cloud</button>
            <div id="loginError" class="error-message" aria-live="polite"></div>
          </form>
          <div class="demo-box"><strong>Status:</strong> Supabase mode. Internet access is required for sign-in and cloud data.</div>
        </div>
      </section>
    </main>`;
}

function sidebar() {
  const displayName = state.profile?.display_name || state.user?.user_metadata?.full_name || state.user?.email || "User";
  return `
    <aside class="sidebar" id="sidebar">
      <div class="brand-lockup"><div class="brand-mark">EKH</div><div class="brand-name">EKH OS</div></div>
      <div class="nav-section"><div class="nav-label">Workspace</div><nav class="nav-list">
        ${navItems.slice(0, 8).map(([id, icon, label]) => `
          <button class="nav-item ${state.currentPage === id ? "active" : ""}" data-page="${id}">
            <span class="nav-icon">${icon}</span><span>${label}</span>
          </button>`).join("")}
      </nav></div>
      <div class="nav-section"><div class="nav-label">Administration</div><nav class="nav-list">
        ${navItems.slice(8).map(([id, icon, label]) => `
          <button class="nav-item ${state.currentPage === id ? "active" : ""}" data-page="${id}">
            <span class="nav-icon">${icon}</span><span>${label}</span>
          </button>`).join("")}
      </nav></div>
      <div class="sidebar-footer">
        <div class="user-mini"><div class="avatar">${initials(displayName)}</div><div><strong>${escapeHtml(displayName)}</strong><small>${escapeHtml(roleLabel(currentRole()))}</small></div></div>
        <button id="logoutBtn" class="nav-item" style="margin-top:8px"><span class="nav-icon">↪</span>Sign Out</button>
      </div>
    </aside>`;
}

function appShell() {
  return `
    <div class="app-shell">
      ${sidebar()}
      <section class="main">
        <header class="topbar">
          <div class="topbar-left"><button class="icon-btn mobile-menu" id="mobileMenu">☰</button><div class="page-title">${pageTitles[state.currentPage]}</div></div>
          <div class="topbar-actions">
            <span class="cloud-status"><span class="cloud-dot"></span>Cloud Connected</span>
            <button class="icon-btn" id="refreshBtn" title="Refresh cloud data">↻</button>
            <button class="icon-btn" id="themeBtn">${state.darkMode ? "☀" : "☾"}</button>
          </div>
        </header>
        <div class="content">${renderPage()}</div>
      </section>
      ${renderProjectModal()}
      ${renderDeleteModal()}
    </div>`;
}

function statCard(icon, value, label, badge, badgeClass = "badge-primary") {
  return `<div class="card stat-card"><div class="stat-top"><div class="stat-icon">${icon}</div><span class="badge ${badgeClass}">${badge}</span></div><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
}

function dashboardPage() {
  const active = state.projects.filter((project) => project.status === "Active").length;
  const average = state.projects.length
    ? Math.round(state.projects.reduce((sum, project) => sum + project.progress, 0) / state.projects.length)
    : 0;
  const displayName = state.profile?.display_name || state.user?.email || "Azuar";

  return `
    <section class="welcome-banner galaxy-panel">
      <div class="welcome-glow welcome-glow-one"></div>
      <div class="welcome-glow welcome-glow-two"></div>
      <div class="welcome-copy">
        <span class="eyebrow">Mission Control</span>
        <h1>Welcome back, ${escapeHtml(displayName.split(" ")[0])}!</h1>
        <p>Monitor current projects, assigned tasks and operational priorities.</p>
        <div class="welcome-actions">
          <button class="btn btn-primary" data-page="projects">Manage Projects</button>
          <button class="btn btn-ghost" data-page="team">View Team</button>
        </div>
      </div>
      <img loading="lazy" decoding="async" class="welcome-character" src="assets/characters/aiden-welcome.webp" alt="Aiden mengalu-alukan pengguna">
    </section>

    <div class="grid stats-grid">
      ${statCard("▣", state.projects.length, "Total Projects", "Cloud")}
      ${statCard("✓", active, "Active Projects", "Live data", "badge-success")}
      ${statCard("◎", `${average}%`, "Average Progress", "PostgreSQL", "badge-primary")}
      ${statCard("☁", "Online", "Storage mode", "Supabase", "badge-success")}
    </div>


    <section class="mia-command galaxy-panel">
      <div class="mia-command-copy">
        <span class="eyebrow">Mia Command Center</span>
        <h2>Convert an instruction into a structured task draft.</h2>
        <p>Enter an instruction. The system will identify relevant team members, projects and due dates, then prepare a task draft for review.</p>
      </div>
      <div class="mia-command-form">
        <textarea class="input" id="miaInstruction" rows="3" placeholder="Example: Ask Zack to prepare seven Threads posts for English Kids Hub next week."></textarea>
        <div class="mia-command-actions">
          <span class="helper-text">The task remains a draft until it is reviewed and confirmed.</span>
          <button class="btn btn-primary" id="createMiaDraftBtn">Prepare Task Draft</button>
        </div>
        <div id="miaCommandError" class="error-message" aria-live="polite"></div>
      </div>
    </section>

    <div class="grid dashboard-grid">
      <div class="card galaxy-panel">
        <div class="card-title"><h3>Recent Projects</h3><button class="btn btn-secondary" data-page="projects">View All</button></div>
        ${state.projects.length ? `<div class="list">${state.projects.slice(0, 4).map((project) => `
          <div class="list-item"><div class="list-item-main"><div class="stat-icon">▣</div><div><h4>${escapeHtml(project.name)}</h4><p>${escapeHtml(project.owner)} · ${escapeHtml(project.category)}</p></div></div><span class="badge ${statusBadge(project.status)}">${escapeHtml(project.status)}</span></div>`).join("")}</div>` :
          `<div class="empty-inline">No projects are available. Create a project to begin tracking delivery.</div>`}
      </div>

      <div class="card galaxy-panel workflow-card">
        <div class="workflow-copy">
          <span class="eyebrow">Workflow Companion</span>
          <h3>Team operations and responsibilities are managed through the central directory.</h3>
          <p>Review team roles, access status and primary project assignments.</p>
          <button class="btn btn-ghost" data-page="team">Open Team Directory</button>
        </div>
        <img loading="lazy" decoding="async" class="workflow-character" src="assets/characters/lily-clipboard.webp" alt="Lily memegang clipboard">
      </div>
    </div>
    </div>`;
}

function projectsPage() {
  return `
    <div class="page-header">
      <div><h1>Projects</h1><p>Manage project ownership, progress, status and delivery dates.</p></div>
      <button class="btn btn-primary" id="newProjectBtn">+ New Project</button>
    </div>
    <div class="grid project-summary-grid">
      ${statCard("▣", state.projects.length, "Total Projects", "Projects")}
      ${statCard("✓", state.projects.filter((p) => p.status === "Active").length, "Active", "Workspace", "badge-success")}
      ${statCard("◫", state.projects.filter((p) => p.status === "Review").length, "In Review", "Workspace", "badge-primary")}
      ${statCard("Ⅱ", state.projects.filter((p) => p.status === "Paused").length, "Paused", "Workspace", "badge-warning")}
    </div>
    <div class="card table-wrap">
      ${state.projects.length ? `
        <table>
          <thead><tr><th>Project</th><th>Category</th><th>Status</th><th>Progress</th><th>Lead</th><th>Due Date</th><th>Actions</th></tr></thead>
          <tbody>${state.projects.map((project) => `
            <tr>
              <td><strong>${escapeHtml(project.name)}</strong><div class="table-subtext">${escapeHtml(project.description)}</div></td>
              <td>${escapeHtml(project.category)}</td>
              <td><span class="badge ${statusBadge(project.status)}">${escapeHtml(project.status)}</span></td>
              <td><div class="mini-progress"><span style="width:${project.progress}%"></span></div><small>${project.progress}%</small></td>
              <td>${escapeHtml(project.owner)}</td>
              <td>${formatDate(project.dueDate)}</td>
              <td><div class="table-actions">
                ${canEditProjects() ? `<button class="btn btn-secondary btn-small" data-edit-project="${project.id}">Edit</button>` : ""}
                ${canDeleteProjects() ? `<button class="btn btn-danger btn-small" data-delete-project="${project.id}">Delete</button>` : ""}
                ${!canEditProjects() && !canDeleteProjects() ? `<span class="muted">View only</span>` : ""}
              </div></td>
            </tr>`).join("")}</tbody>
        </table>` : `
        <div class="empty-state"><div class="empty-icon">☁</div><h3>The Projects table is empty</h3><p>Create the first project. The record will appear in the Projects Table Editor after it is saved.</p><button class="btn btn-primary" id="emptyNewProjectBtn">+ New Project</button></div>`}
    </div>`;
}

function renderProjectModal() {
  if (!state.projectModal) return "";
  const editing = Boolean(state.projectModal.id);
  const project = state.projectModal;

  return `
    <div class="modal-backdrop" id="projectModalBackdrop">
      <section class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header"><div><h2>${editing ? "Edit Project" : "New Project"}</h2><p>Project information will be stored securely.</p></div><button class="icon-btn" id="closeProjectModal">×</button></div>
        <form id="projectForm">
          <div class="form-grid">
            <div class="form-group form-span-2"><label for="projectName">Project Name *</label><input class="input" id="projectName" maxlength="80" value="${escapeHtml(project.name || "")}" required></div>
            <div class="form-group"><label for="projectCategory">Category *</label><input class="input" id="projectCategory" maxlength="50" value="${escapeHtml(project.category || "")}" required></div>
            <div class="form-group"><label for="projectOwner">Project Lead *</label><input class="input" id="projectOwner" maxlength="50" value="${escapeHtml(project.owner || "")}" required></div>
            <div class="form-group"><label for="projectStatus">Status *</label><select class="input" id="projectStatus">${["Active","Review","Paused","Completed","Cancelled"].map((status) => `<option ${project.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></div>
            <div class="form-group"><label for="projectProgress">Progress (%) *</label><input class="input" id="projectProgress" type="number" min="0" max="100" value="${Number(project.progress || 0)}" required></div>
            <div class="form-group"><label for="projectDueDate">Due Date</label><input class="input" id="projectDueDate" type="date" value="${escapeHtml(project.dueDate || "")}"></div>
            <div class="form-group form-span-2"><label for="projectDescription">Description *</label><textarea class="input" id="projectDescription" rows="4" maxlength="300" required>${escapeHtml(project.description || "")}</textarea></div>
          </div>
          <div id="projectFormError" class="error-message" aria-live="polite"></div>
          <div class="modal-actions"><button class="btn btn-secondary" type="button" id="cancelProjectModal">Cancel</button><button class="btn btn-primary" id="saveProjectBtn" type="submit">${editing ? "Save Project" : "Create Project"}</button></div>
        </form>
      </section>
    </div>`;
}

function renderDeleteModal() {
  if (!state.deleteProjectId) return "";
  const project = state.projects.find((item) => item.id === state.deleteProjectId);
  if (!project) return "";

  return `
    <div class="modal-backdrop">
      <section class="modal-card modal-card-small" role="alertdialog" aria-modal="true">
        <div class="danger-symbol">!</div><h2>Delete project?</h2>
        <p>The project <strong>${escapeHtml(project.name)}</strong> will be permanently deleted.</p>
        <div class="modal-actions"><button class="btn btn-secondary" id="cancelDeleteProject">Cancel</button><button class="btn btn-danger-solid" id="confirmDeleteProject">Delete</button></div>
      </section>
    </div>`;
}


function tasksPage() {
  const tasks = [...state.tasks].sort((a, b) => {
    const dueA = a.due_date || "9999-12-31";
    const dueB = b.due_date || "9999-12-31";
    if (dueA !== dueB) return dueA.localeCompare(dueB);
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const rows = tasks.map((task) => `
    <tr>
      <td>
        <strong>${escapeHtml(task.title)}</strong>
        <div class="table-subtext">${escapeHtml(projectName(task.project_id))}</div>
      </td>
      <td><span class="badge badge-${task.priority === "critical" ? "danger" : task.priority === "high" ? "warning" : "primary"}">${escapeHtml(taskPriorityLabel(task.priority))}</span></td>
      <td><span class="badge badge-neutral">${escapeHtml(taskStatusLabel(task.status))}</span></td>
      <td>${escapeHtml(profileName(task.assignee_profile_id))}</td>
      <td>${escapeHtml(profileName(task.reviewer_profile_id))}</td>
      <td>${escapeHtml(taskDueLabel(task.due_date))}</td>
      <td>${canManageTasks() ? `<button class="btn btn-secondary btn-small" data-edit-task="${task.id}">Manage</button>` : `<span class="muted">View only</span>`}</td>
    </tr>`).join("");

  return `
    <div class="page-header">
      <div>
        
        <h1>Tasks</h1>
        <p>Manage assignments, approvals, priorities and delivery deadlines.</p>
      </div>
      <div class="page-header-actions">
        <span class="badge ${canManageTasks() ? "badge-success" : "badge-neutral"}">${canManageTasks() ? "Management access" : "View only"}</span>
        ${canManageTasks() ? `<button class="btn btn-primary" id="newTaskBtn">+ Add Task</button>` : ""}
      </div>
    </div>

    <div class="grid stats-grid">
      ${statCard("✓", tasks.length, "Total Tasks", "Semua status")}
      ${statCard("◷", tasks.filter((task) => task.status === "in_progress").length, "In Progress", "In Progress", "badge-primary")}
      ${statCard("⌕", tasks.filter((task) => task.status === "review").length, "Pending Review", "Review", "badge-warning")}
      ${statCard("★", tasks.filter((task) => task.status === "completed").length, "Completed", "Completed", "badge-success")}
    </div>

    <section class="galaxy-panel">
      <div class="section-header">
        <div>
          
          <h2>Task List</h2>
        </div>
      </div>

      ${tasks.length
        ? `<div class="table-wrap">
            <table class="task-table">
              <thead><tr><th>Task</th><th>Priority</th><th>Status</th><th>Assigned To</th><th>Reviewer</th><th>Due Date</th><th>Actions</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>`
        : `<div class="empty-state">
            <img loading="lazy" decoding="async" src="assets/characters/lily-clipboard.webp" alt="Lily dengan clipboard">
            <h3>No task records available</h3>
            <p>Create the first task and assign it to the appropriate project and team member.</p>
            ${canManageTasks() ? `<button class="btn btn-primary" id="emptyNewTaskBtn">+ Add Task</button>` : ""}
          </div>`}
    </section>

    ${renderTaskModal()}
    ${renderDeleteTaskModal()}
  `;
}

function renderTaskModal() {
  if (!state.taskModal) return "";
  const task = state.taskModal;
  const isCreate = state.taskCreateMode;

  return `
    <div class="modal-backdrop">
      <section class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div>
            <h2>${isCreate ? "Add Task" : "Manage Task"}</h2>
            <p>Define the instruction, expected outcome and task ownership.</p>
          </div>
          <button class="icon-btn" id="closeTaskModal">×</button>
        </div>
        <form id="taskForm">
          <div class="form-grid">
            <div class="form-group form-span-2"><label for="taskTitle">Task Title *</label><input class="input" id="taskTitle" value="${escapeHtml(task.title || "")}" required></div>
            <div class="form-group form-span-2"><label for="taskDescription">Description</label><textarea class="input" id="taskDescription" rows="4">${escapeHtml(task.description || "")}</textarea></div>
            <div class="form-group form-span-2"><label for="taskOutcome">Expected Outcome</label><textarea class="input" id="taskOutcome" rows="3">${escapeHtml(task.expected_outcome || "")}</textarea></div>

            <div class="form-group">
              <label for="taskProject">Project</label>
              <select class="input" id="taskProject" ${state.projects.length ? "" : "disabled"}>
                <option value="">No project</option>
                ${state.projects.map((project) => `<option value="${project.id}" ${task.project_id === project.id ? "selected" : ""}>${escapeHtml(project.name)}</option>`).join("")}
              </select>
            </div>

            <div class="form-group">
              <label for="taskAssignee">Assigned To</label>
              <select class="input" id="taskAssignee" ${state.profiles.length ? "" : "disabled"}>
                <option value="">Unassigned</option>
                ${sortedProfiles().map((profile) => `<option value="${profile.id}" ${task.assignee_profile_id === profile.id ? "selected" : ""}>${escapeHtml(profile.display_name)}</option>`).join("")}
              </select>
            </div>

            <div class="form-group">
              <label for="taskReviewer">Reviewer</label>
              <select class="input" id="taskReviewer" ${state.profiles.length ? "" : "disabled"}>
                <option value="">Unassigned</option>
                ${sortedProfiles().map((profile) => `<option value="${profile.id}" ${task.reviewer_profile_id === profile.id ? "selected" : ""}>${escapeHtml(profile.display_name)}</option>`).join("")}
              </select>
            </div>

            <div class="form-group"><label for="taskDueDate">Due Date</label><input class="input" id="taskDueDate" type="date" value="${escapeHtml(task.due_date || "")}"></div>
            <div class="form-group"><label for="taskStatus">Status *</label><select class="input" id="taskStatus">${Object.entries(TASK_STATUS).map(([key, label]) => `<option value="${key}" ${task.status === key ? "selected" : ""}>${label}</option>`).join("")}</select></div>
            <div class="form-group"><label for="taskPriority">Priority *</label><select class="input" id="taskPriority">${Object.entries(TASK_PRIORITY).map(([key, label]) => `<option value="${key}" ${task.priority === key ? "selected" : ""}>${label}</option>`).join("")}</select></div>
          </div>

          <div class="workflow-notice">
            <strong>Workflow:</strong> Draft → Assigned → In Progress → Review → Completed
          </div>
          <div id="taskFormError" class="error-message" aria-live="polite"></div>
          <div class="modal-actions profile-modal-actions">
            ${!isCreate && canDeleteTasks() ? `<button class="btn btn-danger profile-fire-btn" type="button" id="deleteTaskBtn">Delete</button>` : ""}
            <div class="modal-actions-right">
              <button class="btn btn-secondary" type="button" id="cancelTaskModal">Cancel</button>
              <button class="btn btn-primary" id="saveTaskBtn" type="submit">${isCreate ? "Add Task" : "Save Task"}</button>
            </div>
          </div>
        </form>
      </section>
    </div>
  `;
}

function renderDeleteTaskModal() {
  if (!state.deleteTaskId) return "";
  const task = state.tasks.find((item) => item.id === state.deleteTaskId);
  if (!task) return "";
  return `
    <div class="modal-backdrop">
      <section class="modal-card modal-card-small" role="alertdialog" aria-modal="true">
        <div class="danger-symbol">!</div>
        <h2>Delete task?</h2>
        <p>The task <strong>${escapeHtml(task.title)}</strong> will be permanently deleted.</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" id="cancelDeleteTask">Cancel</button>
          <button class="btn btn-danger-solid" id="confirmDeleteTask">Delete</button>
        </div>
      </section>
    </div>`;
}

async function openTaskModal(task = null) {
  if (state.routeLoading) return;
  state.routeLoading = true;
  document.body.classList.add("is-route-loading");

  try {
    const requests = [];

    if (!state.dataLoaded.projects) {
      requests.push(
        EKHStorage.getProjects().then((projects) => {
          state.projects = projects;
          state.dataLoaded.projects = true;
        })
      );
    }

    if (!state.dataLoaded.profiles) {
      requests.push(
        EKHStorage.getProfiles().then((profiles) => {
          state.profiles = profiles;
          state.dataLoaded.profiles = true;
        })
      );
    }

    await Promise.all(requests);

    state.taskCreateMode = !task;
    state.taskModal = task ? { ...task } : {
      title: "",
      description: "",
      expected_outcome: "",
      project_id: "",
      assignee_profile_id: "",
      reviewer_profile_id: "",
      status: "todo",
      priority: "medium",
      due_date: ""
    };
  } catch (error) {
    console.error(error);
    showToast(readableError(error));
  } finally {
    state.routeLoading = false;
    document.body.classList.remove("is-route-loading");
    render();
  }
}

function closeTaskModal() {
  state.taskModal = null;
  state.taskCreateMode = false;
  render();
}

async function handleTaskSubmit(event) {
  event.preventDefault();
  const errorBox = document.getElementById("taskFormError");
  const button = document.getElementById("saveTaskBtn");
  const input = {
    title: document.getElementById("taskTitle").value.trim(),
    description: document.getElementById("taskDescription").value.trim(),
    expectedOutcome: document.getElementById("taskOutcome").value.trim(),
    projectId: document.getElementById("taskProject").value,
    assigneeProfileId: document.getElementById("taskAssignee").value,
    reviewerProfileId: document.getElementById("taskReviewer").value,
    dueDate: document.getElementById("taskDueDate").value,
    status: document.getElementById("taskStatus").value,
    priority: document.getElementById("taskPriority").value
  };

  if (!input.title) {
    errorBox.textContent = "Task Title wajib diisi.";
    return;
  }

  button.disabled = true;
  button.textContent = state.taskCreateMode ? "Adding..." : "Saving...";

  try {
    if (state.taskCreateMode) {
      await EKHStorage.createTask(input);
      showToast("Task created successfully.");
    } else {
      await EKHStorage.updateTask(state.taskModal.id, input);
      showToast("Task updated successfully.");
    }
    state.tasks = await EKHStorage.getTasks();
    state.taskModal = null;
    state.taskCreateMode = false;
    render();
  } catch (error) {
    console.error(error);
    errorBox.textContent = readableError(error);
    button.disabled = false;
    button.textContent = state.taskCreateMode ? "Add Task" : "Save Task";
  }
}

async function deleteSelectedTask() {
  try {
    await EKHStorage.deleteTask(state.deleteTaskId);
    state.tasks = await EKHStorage.getTasks();
    state.deleteTaskId = null;
    render();
    showToast("Task deleted successfully.");
  } catch (error) {
    console.error(error);
    showToast(readableError(error));
  }
}


function commandCenterPage() {
  return `
    <div class="page-header">
      <div>
        
        <h1>Mia Command Center</h1>
        <p>Prepare structured task assignments from operational instructions.</p>
      </div>
    </div>
    <section class="mia-command galaxy-panel mia-command-standalone">
      <div class="mia-command-copy">
        <h2>Create a structured task instruction.</h2>
        <p>Task fields are prepared for review before any record is created.</p>
      </div>
      <div class="mia-command-form">
        <textarea class="input" id="miaInstruction" rows="5" placeholder="Example: Assign Jeff to review the English Adventure delete workflow tomorrow."></textarea>
        <div class="mia-command-actions">
          <span class="helper-text">Include a team member, project or due date to prefill the relevant fields.</span>
          <button class="btn btn-primary" id="createMiaDraftBtn">Prepare Task Draft</button>
        </div>
        <div id="miaCommandError" class="error-message" aria-live="polite"></div>
      </div>
    </section>`;
}

function genericPage(title, description, icon) {
  return `
    <div class="page-header">
      <div><span class="eyebrow">EKH OS Module</span><h1>${title}</h1><p>${description}</p></div>
    </div>
    <div class="empty-state galaxy-panel character-empty">
      <div>
        <div class="empty-icon">${icon}</div>
        <h3>Module not yet available</h3>
        <p>This module will be introduced after the current workflow has passed quality assurance.</p>
      </div>
      <img loading="lazy" decoding="async" src="assets/characters/lily-clipboard.webp" alt="Lily memantau modul">
    </div>`;
}



const TEAM_GROUPS = {
  executive: { title: "Executive Leadership", subtitle: "Strategy, Operations & Technology" },
  engineering: { title: "Engineering & Product Development", subtitle: "Technology, Product & Quality Assurance" },
  research: { title: "Research, Curriculum & Language", subtitle: "Education, Research & Language Quality" },
  design: { title: "Design & Creative", subtitle: "Visual Identity & Digital Design" },
  marketing: { title: "Marketing & Social Media", subtitle: "Growth, Content & Audience Engagement" },
  other: { title: "Other Team Members", subtitle: "Additional Roles & Support" }
};

function sortedProfiles() {
  return [...state.profiles].sort((a, b) => {
    const orderA = Number(a.display_order ?? 999);
    const orderB = Number(b.display_order ?? 999);
    if (orderA !== orderB) return orderA - orderB;
    return a.display_name.localeCompare(b.display_name);
  });
}

function directoryStatus(profile) {
  return profile.auth_user_id && profile.account_status === "active"
    ? { label: "Login Active", className: "badge-success" }
    : { label: "Directory Profile", className: "badge-primary" };
}

function teamPage() {
  const orderedProfiles = sortedProfiles();
  const departments = [...new Set(orderedProfiles.map((profile) => profile.department))];

  const renderRows = (profiles) => profiles.map((profile) => {
    const status = directoryStatus(profile);
    return `
      <tr>
        <td>
          <div class="team-name-line">
            <strong>${escapeHtml(profile.display_name)}</strong>
            ${profile.team_group === "executive" ? `<span class="badge badge-leadership">Executive</span>` : ""}
          </div>
          
        </td>
        <td>${escapeHtml(profile.job_title)}</td>
        <td>${escapeHtml(profile.department)}</td>
        <td><span class="badge badge-primary">${escapeHtml(roleLabel(profile.access_role))}</span></td>
        <td>${escapeHtml(profile.primary_project || "—")}</td>
        <td><span class="badge ${status.className}">${status.label}</span></td>
        <td>
          ${canManageProfiles()
            ? `<button class="btn btn-secondary btn-small" data-edit-profile="${profile.id}">Manage</button>`
            : `<span class="muted">View only</span>`}
        </td>
      </tr>`;
  }).join("");

  const renderGroup = (groupKey) => {
    const meta = TEAM_GROUPS[groupKey];
    const profiles = orderedProfiles.filter((profile) => (profile.team_group || "other") === groupKey);
    if (!profiles.length) return "";

    return `
      <section class="team-group galaxy-panel">
        <div class="team-group-header">
          <div>
            <span class="eyebrow">${meta.subtitle}</span>
            <h3>${meta.title}</h3>
          </div>
          <span class="badge badge-neutral">${profiles.length} members</span>
        </div>
        <div class="table-wrap">
          <table class="team-table">
            <thead>
              <tr><th>Name</th><th>Job Title</th><th>Department</th><th>Role</th><th>Primary Project</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>${renderRows(profiles)}</tbody>
          </table>
        </div>
      </section>`;
  };

  return `
    <div class="page-header">
      <div>
        
        <h1>Team</h1>
        <p>Manage team structure, roles, access permissions and reporting order.</p>
      </div>
      <div class="page-header-actions">
        <span class="badge ${canManageProfiles() ? "badge-success" : "badge-neutral"}">${canManageProfiles() ? "Management access" : "View only"}</span>
        ${canManageProfiles() ? `<button class="btn btn-primary" id="newTeamMemberBtn">+ Add Team Member</button>` : ""}
      </div>
    </div>

    <div class="grid stats-grid">
      ${statCard("♙", orderedProfiles.length, "Total Members", "Roster")}
      ${statCard("✓", orderedProfiles.filter((p) => p.auth_user_id && p.account_status === "active").length, "Active Logins", "Supabase", "badge-success")}
      ${statCard("◷", orderedProfiles.filter((p) => !p.auth_user_id).length, "Team profiles", "Directory Only", "badge-primary")}
      ${statCard("▦", departments.length, "Departments", "Structure", "badge-primary")}
    </div>

    <div class="team-groups">
      ${["executive", "engineering", "research", "design", "marketing", "other"].map(renderGroup).join("")}
    </div>

    ${renderProfileModal()}
    ${renderDeleteProfileModal()}
  `;
}

function renderProfileModal() {
  if (!state.profileModal) return "";
  const profile = state.profileModal;
  const isCreate = state.profileCreateMode;

  return `
    <div class="modal-backdrop" id="profileModalBackdrop">
      <section class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div>
            <h2>${isCreate ? "Add Team Member" : "Manage Directory Profile"}</h2>
            <p>${isCreate ? "Cipta Directory Profile baharu. Email tidak wajib." : "Update the member's role, department and directory order."}</p>
          </div>
          <button class="icon-btn" id="closeProfileModal">×</button>
        </div>
        <form id="profileForm">
          <div class="form-grid">
            <div class="form-group"><label for="profileDisplayName">Name *</label><input class="input" id="profileDisplayName" value="${escapeHtml(profile.display_name || "")}" required></div>
            <div class="form-group"><label for="profileEmail">Email Auth</label><input class="input" id="profileEmail" type="email" value="${escapeHtml(profile.email || "")}" placeholder="Pilihan"></div>
            <div class="form-group form-span-2"><label for="profileJobTitle">Job Title *</label><input class="input" id="profileJobTitle" value="${escapeHtml(profile.job_title || "")}" required></div>
            <div class="form-group"><label for="profileRole">Access role *</label><select class="input" id="profileRole">${["owner","admin","manager","member","reviewer","viewer"].map((role) => `<option value="${role}" ${profile.access_role === role ? "selected" : ""}>${roleLabel(role)}</option>`).join("")}</select></div>
            <div class="form-group"><label for="profileStatus">Status *</label><select class="input" id="profileStatus">${["active","pending","suspended","inactive"].map((status) => `<option value="${status}" ${profile.account_status === status ? "selected" : ""}>${status}</option>`).join("")}</select></div>
            <div class="form-group"><label for="profileDepartment">Department *</label><input class="input" id="profileDepartment" value="${escapeHtml(profile.department || "")}" required></div>
            <div class="form-group"><label for="profileProject">Primary Project</label><input class="input" id="profileProject" value="${escapeHtml(profile.primary_project || "")}"></div>
            <div class="form-group"><label for="profileTeamGroup">Team group *</label><select class="input" id="profileTeamGroup">${Object.entries(TEAM_GROUPS).map(([key, meta]) => `<option value="${key}" ${profile.team_group === key ? "selected" : ""}>${meta.title}</option>`).join("")}</select></div>
            <div class="form-group"><label for="profileDisplayOrder">Display order *</label><input class="input" id="profileDisplayOrder" type="number" min="1" max="9999" value="${Number(profile.display_order || 999)}" required></div>
            <div class="form-group"><label for="profileJoinedAt">Join Date</label><input class="input" id="profileJoinedAt" type="date" value="${escapeHtml(profile.joined_at || "")}"></div>
          </div>
          <div id="profileFormError" class="error-message" aria-live="polite"></div>
          <div class="modal-actions profile-modal-actions">
            ${!isCreate && profile.access_role !== "owner"
              ? `<button class="btn btn-danger profile-fire-btn" type="button" id="fireProfileBtn">Remove Member</button>`
              : ""}
            <div class="modal-actions-right">
              <button class="btn btn-secondary" type="button" id="cancelProfileModal">Cancel</button>
              ${!isCreate && profile.email && !profile.auth_user_id ? `<button class="btn btn-secondary" type="button" id="linkProfileBtn">Link Auth User</button>` : ""}
              <button class="btn btn-primary" id="saveProfileBtn" type="submit">${isCreate ? "Add Member" : "Save Profile"}</button>
            </div>
          </div>
        </form>
      </section>
    </div>
  `;
}

function renderDeleteProfileModal() {
  if (!state.deleteProfileId) return "";
  const profile = state.profiles.find((item) => item.id === state.deleteProfileId);
  if (!profile) return "";

  return `
    <div class="modal-backdrop">
      <section class="modal-card modal-card-small" role="alertdialog" aria-modal="true">
        <div class="danger-symbol">!</div>
        <h2>Remove team member?</h2>
        <p>The profile for <strong>${escapeHtml(profile.display_name)}</strong> will be removed from the Team Directory.</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" id="cancelDeleteProfile">Cancel</button>
          <button class="btn btn-danger-solid" id="confirmDeleteProfile">Remove Member</button>
        </div>
      </section>
    </div>`;
}

function settingsPage() {
  return `
    <div class="page-header"><div><h1>Settings</h1><p>Status integrasi Supabase semasa.</p></div></div>
    <div class="grid settings-grid">
      <div class="card"><div class="card-title"><h3>Cloud connection</h3><span class="badge badge-success">Connected</span></div>
        <div class="setting-row"><div><h4>Project host</h4><p>zhpqqxdnhhpvrgwnjwrh.supabase.co</p></div><span class="badge badge-primary">Supabase</span></div>
        <div class="setting-row"><div><h4>Authenticated user</h4><p>${escapeHtml(state.user?.email || "")}</p></div><span class="badge badge-success">Active</span></div>
        <div class="setting-row"><div><h4>Profile role</h4><p>${escapeHtml(state.profile?.display_name || "Profile not linked")}</p></div><span class="badge ${state.profile ? "badge-success" : "badge-danger"}">${escapeHtml(roleLabel(currentRole()))}</span></div>
        <div class="setting-row"><div><h4>Data source</h4><p>public.projects through RLS</p></div><span class="badge badge-primary">PostgreSQL</span></div>
      </div>
      <div class="card"><div class="card-title"><h3>Preferences</h3></div>
        <div class="setting-row"><div><h4>Dark mode</h4><p>UI preferences remain on this browser.</p></div><button class="toggle ${state.darkMode ? "on" : ""}" id="settingsTheme"><span></span></button></div>
      </div>
    </div>`;
}

function renderPage() {
  switch (state.currentPage) {
    case "dashboard": return dashboardPage();
    case "projects": return projectsPage();
    case "mission-board": return genericPage("Mission Board", "Strategic team objectives.", "◎");
    case "command-center": return commandCenterPage();
    case "tasks": return tasksPage();
    case "calendar": return genericPage("Calendar", "Deadlines and operational schedules.", "▦");
    case "documents": return genericPage("Documents", "Company files and working materials.", "▤");
    case "notifications": return genericPage("Notifications", "Important reminders and activity.", "◉");
    case "team": return teamPage();
    case "settings": return settingsPage();
    default: return dashboardPage();
  }
}

function render() {
  document.body.classList.toggle("dark", state.darkMode);
  document.body.classList.toggle("is-booting", state.booting);

  const modalOpen = Boolean(
    state.projectModal ||
    state.deleteProjectId ||
    state.profileModal ||
    state.deleteProfileId ||
    state.taskModal ||
    state.deleteTaskId
  );

  document.body.classList.toggle("modal-open", modalOpen);
  document.getElementById("app").innerHTML = state.session ? appShell() : loginView();
  bindEvents();
}

async function refreshProjects(showMessage = false) {
  try {
    state.dataLoaded = { projects: false, profiles: false, tasks: false };
      state.dataRequests = { projects: null, profiles: null, tasks: null };
    state.profile = await EKHStorage.getCurrentProfile();
    await ensureRouteData(state.currentPage);
    state.connectionError = state.profile ? "" : "This Supabase account is not linked to a team profile.";
    if (showMessage) showToast("Data refreshed successfully.");
  } catch (error) {
    console.error(error);
    state.connectionError = readableError(error);
    if (showMessage) showToast("Unable to refresh data.");
  }
  render();
}

function readableError(error) {
  const message = error?.message || "Unknown error.";
  if (message.includes("Failed to fetch")) return "Unable to connect to Supabase. Check your internet connection.";
  if (message.includes("Invalid login credentials")) return "The email address or password is incorrect.";
  if (message.includes("Email not confirmed")) return "The user's email address has not been confirmed in Supabase.";
  if (message.includes("row-level security")) return "The operation was blocked by Row Level Security or your access role.";
  if (message.includes("profiles")) return "The profiles table is unavailable. Run the Sprint 0.5 SQL migration.";
  if (message.includes("Insufficient permission")) return "Your role is not permitted to perform this action.";
  if (message.includes("Auth user not found")) return "No Supabase Authentication user exists for that email address.";
  return message;
}

function openProjectModal(project = null) {
  state.projectModal = project ? { ...project } : {
    name: "", category: "", description: "", status: "Active",
    owner: "", progress: 0, dueDate: ""
  };
  render();
  setTimeout(() => document.getElementById("projectName")?.focus(), 0);
}

function closeProjectModal() {
  state.projectModal = null;
  render();
}

async function handleProjectSubmit(event) {
  event.preventDefault();
  const button = document.getElementById("saveProjectBtn");
  const errorBox = document.getElementById("projectFormError");
  const data = {
    name: document.getElementById("projectName").value.trim(),
    category: document.getElementById("projectCategory").value.trim(),
    owner: document.getElementById("projectOwner").value.trim(),
    status: document.getElementById("projectStatus").value,
    progress: Number(document.getElementById("projectProgress").value),
    dueDate: document.getElementById("projectDueDate").value,
    description: document.getElementById("projectDescription").value.trim()
  };

  if (!data.name || !data.category || !data.owner || !data.description) {
    errorBox.textContent = "Complete all required fields.";
    return;
  }
  if (!Number.isFinite(data.progress) || data.progress < 0 || data.progress > 100) {
    errorBox.textContent = "Progress mesti antara 0 hingga 100.";
    return;
  }

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    if (state.projectModal.id) {
      await EKHStorage.updateProject(state.projectModal.id, data);
      showToast("Project cloud berjaya dikemas kini.");
    } else {
      await EKHStorage.createProject(data);
      showToast("Project created successfully.");
    }
    state.projectModal = null;
    state.projects = await EKHStorage.getProjects();
    render();
  } catch (error) {
    console.error(error);
    errorBox.textContent = readableError(error);
    button.disabled = false;
    button.textContent = state.projectModal.id ? "Save to Cloud" : "Create in Cloud";
  }
}

async function confirmDeleteProject() {
  const projectId = state.deleteProjectId;
  try {
    await EKHStorage.deleteProject(projectId);
    state.deleteProjectId = null;
    state.projects = await EKHStorage.getProjects();
    render();
    showToast("Project deleted successfully.");
  } catch (error) {
    console.error(error);
    showToast(readableError(error));
  }
}


function openProfileModal(profile = null) {
  state.profileCreateMode = !profile;
  state.profileModal = profile ? { ...profile } : {
    display_name: "",
    email: "",
    job_title: "",
    access_role: "member",
    department: "",
    primary_project: "",
    account_status: "pending",
    joined_at: "",
    team_group: "other",
    display_order: 999
  };
  render();
}

function closeProfileModal() {
  state.profileModal = null;
  state.profileCreateMode = false;
  render();
}

async function handleProfileSubmit(event) {
  event.preventDefault();
  const errorBox = document.getElementById("profileFormError");
  const button = document.getElementById("saveProfileBtn");

  const changes = {
    displayName: document.getElementById("profileDisplayName").value.trim(),
    email: document.getElementById("profileEmail").value.trim(),
    jobTitle: document.getElementById("profileJobTitle").value.trim(),
    accessRole: document.getElementById("profileRole").value,
    accountStatus: document.getElementById("profileStatus").value,
    department: document.getElementById("profileDepartment").value.trim(),
    primaryProject: document.getElementById("profileProject").value.trim(),
    teamGroup: document.getElementById("profileTeamGroup").value,
    displayOrder: Number(document.getElementById("profileDisplayOrder").value),
    joinedAt: document.getElementById("profileJoinedAt").value
  };

  if (!changes.displayName || !changes.jobTitle || !changes.department || !changes.teamGroup) {
    errorBox.textContent = "Complete all required fields.";
    return;
  }

  if (!Number.isInteger(changes.displayOrder) || changes.displayOrder < 1 || changes.displayOrder > 9999) {
    errorBox.textContent = "Display order must be between 1 and 9999.";
    return;
  }

  button.disabled = true;
  button.textContent = state.profileCreateMode ? "Adding..." : "Saving...";

  try {
    if (state.profileCreateMode) {
      await EKHStorage.createProfile(changes);
      showToast("Team member added successfully.");
    } else {
      await EKHStorage.updateProfile(state.profileModal.id, changes);
      showToast("Team profile updated successfully.");
    }

    state.profiles = await EKHStorage.getProfiles();
    state.profile = await EKHStorage.getCurrentProfile();
    state.profileModal = null;
    state.profileCreateMode = false;
    render();
  } catch (error) {
    console.error(error);
    errorBox.textContent = readableError(error);
    button.disabled = false;
    button.textContent = state.profileCreateMode ? "Add Member" : "Save Profile";
  }
}

async function deleteSelectedProfile() {
  try {
    await EKHStorage.deleteProfile(state.deleteProfileId);
    state.profiles = await EKHStorage.getProfiles();
    state.deleteProfileId = null;
    render();
    showToast("Team member removed successfully.");
  } catch (error) {
    console.error(error);
    showToast(readableError(error));
  }
}

async function linkCurrentProfile() {
  const email = document.getElementById("profileEmail").value.trim();
  const errorBox = document.getElementById("profileFormError");
  if (!email) {
    errorBox.textContent = "Masukkan e-mel pengguna Supabase Auth dahulu.";
    return;
  }

  try {
    await EKHStorage.linkProfileToAuthUser(state.profileModal.id, email);
    state.profiles = await EKHStorage.getProfiles();
    state.profileModal = null;
    render();
    showToast("Profil berjaya dipautkan kepada akaun Auth.");
  } catch (error) {
    console.error(error);
    errorBox.textContent = readableError(error);
  }
}


async function handleMiaCommand() {
  if (state.routeLoading) return;
  const input = document.getElementById("miaInstruction");
  const errorBox = document.getElementById("miaCommandError");
  const instruction = input?.value.trim() || "";

  if (!instruction) {
    if (errorBox) errorBox.textContent = "Enter an instruction before creating a task draft.";
    return;
  }

  state.routeLoading = true;
  document.body.classList.add("is-route-loading");

  try {
    const requests = [];

    if (!state.dataLoaded.projects) {
      requests.push(
        EKHStorage.getProjects().then((projects) => {
          state.projects = projects;
          state.dataLoaded.projects = true;
        })
      );
    }

    if (!state.dataLoaded.profiles) {
      requests.push(
        EKHStorage.getProfiles().then((profiles) => {
          state.profiles = profiles;
          state.dataLoaded.profiles = true;
        })
      );
    }

    await Promise.all(requests);

    state.taskCreateMode = true;
    state.taskModal = createMiaTaskDraft(instruction);
  } catch (error) {
    console.error(error);
    state.connectionError = readableError(error);
    showToast(readableError(error));
  } finally {
    state.routeLoading = false;
    document.body.classList.remove("is-route-loading");
    render();
  }
}

function bindEvents() {
  document.querySelectorAll("[data-page]").forEach((element) => {
    element.addEventListener("click", async () => {
      const nextPage = element.dataset.page;
      if (nextPage === state.currentPage) return;

      state.currentPage = nextPage;
      render();

      await ensureRouteData(nextPage);

      if (state.currentPage === nextPage) {
        render();
      }
    });
  });

  document.getElementById("loginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = document.getElementById("loginButton");
    const errorBox = document.getElementById("loginError");
    button.disabled = true;
    button.textContent = "Connecting...";

    try {
      await EKHStorage.signIn(
        document.getElementById("email").value.trim(),
        document.getElementById("password").value
      );
      const session = await EKHStorage.getSession();
      state.session = session;
      state.user = session?.user || null;
      state.profile = null;
      state.dataLoaded = { projects: false, profiles: false, tasks: false };
      state.dataRequests = { projects: null, profiles: null, tasks: null };
      state.connectionError = "";
      render();

      const profilePromise = EKHStorage.getCurrentProfile()
        .then((profile) => {
          state.profile = profile;
          if (!profile) {
            state.connectionError = "This account is not linked to a team profile.";
          }
        });

      await Promise.allSettled([profilePromise, ensureRouteData(state.currentPage)]);
      render();
    } catch (error) {
      console.error(error);
      errorBox.textContent = readableError(error);
      button.disabled = false;
      button.textContent = "Sign In to Cloud";
    }
  });

  document.getElementById("logoutBtn")?.addEventListener("click", async () => {
    try {
      await EKHStorage.signOut();
    } finally {
      state.session = null;
      state.user = null;
      state.profile = null;
      state.profiles = [];
      state.projects = [];
      state.tasks = [];
      state.dataLoaded = { projects: false, profiles: false, tasks: false };
      state.dataRequests = { projects: null, profiles: null, tasks: null };
      render();
    }
  });

  const toggleTheme = () => {
    state.darkMode = !state.darkMode;
    localStorage.setItem("ekh_ui_dark", String(state.darkMode));
    render();
  };

  document.getElementById("themeBtn")?.addEventListener("click", toggleTheme);
  document.getElementById("settingsTheme")?.addEventListener("click", toggleTheme);
  document.getElementById("refreshBtn")?.addEventListener("click", () => refreshProjects(true));
  document.getElementById("mobileMenu")?.addEventListener("click", () => document.getElementById("sidebar")?.classList.toggle("open"));

  document.getElementById("newProjectBtn")?.addEventListener("click", () => openProjectModal());
  document.getElementById("emptyNewProjectBtn")?.addEventListener("click", () => openProjectModal());
  document.querySelectorAll("[data-edit-project]").forEach((button) => button.addEventListener("click", () => {
    const project = state.projects.find((item) => item.id === button.dataset.editProject);
    if (project) openProjectModal(project);
  }));
  document.querySelectorAll("[data-delete-project]").forEach((button) => button.addEventListener("click", () => {
    state.deleteProjectId = button.dataset.deleteProject;
    render();
  }));

  document.getElementById("projectForm")?.addEventListener("submit", handleProjectSubmit);
  document.getElementById("closeProjectModal")?.addEventListener("click", closeProjectModal);
  document.getElementById("cancelProjectModal")?.addEventListener("click", closeProjectModal);
  document.getElementById("projectModalBackdrop")?.addEventListener("click", (event) => {
    if (event.target.id === "projectModalBackdrop") closeProjectModal();
  });
  document.getElementById("cancelDeleteProject")?.addEventListener("click", () => {
    state.deleteProjectId = null;
    render();
  });
  document.getElementById("confirmDeleteProject")?.addEventListener("click", confirmDeleteProject);


  document.getElementById("createMiaDraftBtn")?.addEventListener("click", handleMiaCommand);
  document.getElementById("newTaskBtn")?.addEventListener("click", () => openTaskModal());
  document.getElementById("emptyNewTaskBtn")?.addEventListener("click", () => openTaskModal());
  document.querySelectorAll("[data-edit-task]").forEach((button) => {
    button.addEventListener("click", () => {
      const task = state.tasks.find((item) => item.id === button.dataset.editTask);
      if (task) openTaskModal(task);
    });
  });
  document.getElementById("closeTaskModal")?.addEventListener("click", closeTaskModal);
  document.getElementById("cancelTaskModal")?.addEventListener("click", closeTaskModal);
  document.getElementById("taskForm")?.addEventListener("submit", handleTaskSubmit);
  document.getElementById("deleteTaskBtn")?.addEventListener("click", () => {
    state.deleteTaskId = state.taskModal?.id || null;
    state.taskModal = null;
    state.taskCreateMode = false;
    render();
  });
  document.getElementById("cancelDeleteTask")?.addEventListener("click", () => {
    state.deleteTaskId = null;
    render();
  });
  document.getElementById("confirmDeleteTask")?.addEventListener("click", deleteSelectedTask);

  document.getElementById("newTeamMemberBtn")?.addEventListener("click", () => openProfileModal());

  document.querySelectorAll("[data-edit-profile]").forEach((button) => {
    button.addEventListener("click", () => {
      const profile = state.profiles.find((item) => item.id === button.dataset.editProfile);
      if (profile) openProfileModal(profile);
    });
  });
  document.getElementById("fireProfileBtn")?.addEventListener("click", () => {
    state.deleteProfileId = state.profileModal?.id || null;
    state.profileModal = null;
    state.profileCreateMode = false;
    render();
  });

  document.getElementById("profileForm")?.addEventListener("submit", handleProfileSubmit);
  document.getElementById("closeProfileModal")?.addEventListener("click", closeProfileModal);
  document.getElementById("cancelProfileModal")?.addEventListener("click", closeProfileModal);
  document.getElementById("profileModalBackdrop")?.addEventListener("click", (event) => {
    if (event.target.id === "profileModalBackdrop") closeProfileModal();
  });
  document.getElementById("linkProfileBtn")?.addEventListener("click", linkCurrentProfile);
  document.getElementById("cancelDeleteProfile")?.addEventListener("click", () => {
    state.deleteProfileId = null;
    render();
  });
  document.getElementById("confirmDeleteProfile")?.addEventListener("click", deleteSelectedProfile);

}

function showToast(message) {
  document.querySelector(".toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

async function bootstrap() {
  render();

  if (!window.EKHSupabase?.configured) {
    state.booting = false;
    state.connectionError = window.EKHSupabase?.error || "Supabase is not configured.";
    render();
    return;
  }

  try {
    const session = await Promise.race([
      EKHStorage.getSession(),
      new Promise((resolve) => setTimeout(() => resolve(null), 1800))
    ]);

    state.session = session;
    state.user = session?.user || null;
    state.booting = false;
    render();

    if (session) {
      const profilePromise = EKHStorage.getCurrentProfile()
        .then((profile) => {
          state.profile = profile;
          if (!profile) {
            state.connectionError = "This account is not linked to a team profile.";
          }
        });

      await Promise.allSettled([profilePromise, ensureRouteData(state.currentPage)]);
      render();
    }
  } catch (error) {
    console.error(error);
    state.booting = false;
    state.connectionError = readableError(error);
    render();
  }

  window.EKHSupabase.client.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_OUT") {
      state.session = null;
      state.user = null;
      state.profile = null;
      state.profiles = [];
      state.projects = [];
      state.tasks = [];
      state.dataLoaded = { projects: false, profiles: false, tasks: false };
      state.dataRequests = { projects: null, profiles: null, tasks: null };
      state.booting = false;
      render();
      return;
    }

    if (event === "SIGNED_IN" && session) {
      state.session = session;
      state.user = session.user;
      state.booting = false;
      render();

      const profilePromise = EKHStorage.getCurrentProfile()
        .then((profile) => {
          state.profile = profile;
        });

      await Promise.allSettled([profilePromise, ensureRouteData(state.currentPage)]);
      render();
    }
  });
}

bootstrap();
