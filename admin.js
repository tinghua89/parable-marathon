const ADMIN_CONFIG = {
  apiUrl: "https://script.google.com/macros/s/AKfycbx2xPlulsIAEIPwQZBeqSKqFIIiCAh3ZBcI4obfn-vGcLTs9JUHKW-Z-ClEIKVTyqOe/exec",
  syncEnabled: true
};

const elements = {
  loginPanel: document.querySelector("#loginPanel"),
  dashboard: document.querySelector("#dashboard"),
  adminPassword: document.querySelector("#adminPassword"),
  loginButton: document.querySelector("#loginButton"),
  loginMessage: document.querySelector("#loginMessage"),
  totalStudents: document.querySelector("#totalStudents"),
  completedStudents: document.querySelector("#completedStudents"),
  completedToday: document.querySelector("#completedToday"),
  averageProgress: document.querySelector("#averageProgress"),
  searchInput: document.querySelector("#searchInput"),
  statusFilter: document.querySelector("#statusFilter"),
  refreshButton: document.querySelector("#refreshButton"),
  lastUpdated: document.querySelector("#lastUpdated"),
  studentRows: document.querySelector("#studentRows")
};

let adminPassword = "";
let students = [];

elements.loginButton.addEventListener("click", login);
elements.adminPassword.addEventListener("keydown", (event) => {
  if (event.key === "Enter") login();
});
elements.refreshButton.addEventListener("click", loadStudents);
elements.searchInput.addEventListener("input", renderRows);
elements.statusFilter.addEventListener("change", renderRows);

async function login() {
  adminPassword = elements.adminPassword.value;
  elements.loginMessage.textContent = "";

  if (!adminPassword) {
    elements.loginMessage.textContent = "請輸入管理密碼。";
    return;
  }

  try {
    const response = await callApi("verifyAdmin", { password: adminPassword });
    if (!response.success) throw new Error(response.message || "密碼驗證失敗");
    elements.loginPanel.hidden = true;
    elements.dashboard.hidden = false;
    await loadStudents();
  } catch (error) {
    elements.loginMessage.textContent = error.message || "無法登入，請確認密碼或後端設定。";
  }
}

async function loadStudents() {
  try {
    const response = await callApi("listStudents", { password: adminPassword });
    students = response.data.students || [];
    renderSummary(response.data.summary);
    renderRows();
    elements.lastUpdated.textContent = `資料最後更新：${new Date().toLocaleString("zh-TW")}`;
  } catch (error) {
    elements.lastUpdated.textContent = error.message || "讀取資料失敗。";
  }
}

function renderSummary(summary) {
  const fallback = buildSummary(students);
  const data = summary || fallback;
  elements.totalStudents.textContent = data.totalStudents || 0;
  elements.completedStudents.textContent = data.completedStudents || 0;
  elements.completedToday.textContent = data.completedToday || 0;
  elements.averageProgress.textContent = `${data.averageProgress || 0}%`;
}

function renderRows() {
  const keyword = elements.searchInput.value.trim().toLowerCase();
  const status = elements.statusFilter.value;
  const filtered = students.filter((student) => {
    const matchesKeyword = !keyword ||
      String(student.studentId || "").toLowerCase().includes(keyword) ||
      String(student.displayName || "").toLowerCase().includes(keyword);
    const matchesStatus = !status || student.status === status;
    return matchesKeyword && matchesStatus;
  });

  elements.studentRows.innerHTML = "";

  if (!filtered.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 8;
    cell.textContent = "目前沒有符合條件的學生資料。";
    row.appendChild(cell);
    elements.studentRows.appendChild(row);
    return;
  }

  filtered.forEach((student) => {
    const row = document.createElement("tr");
    const statusClass = student.status === "已完成" ? "done" : student.status === "今日已完成" ? "today" : student.status === "進度落後" ? "behind" : "";
    row.innerHTML = `
      <td>${escapeHtml(student.studentId)}</td>
      <td>${escapeHtml(student.displayName)}</td>
      <td>${Number(student.completedQuestions || 0)} / 20</td>
      <td>${Number(student.progressPercentage || 0)}%</td>
      <td>${escapeHtml(student.lastCompletedRange || "-")}</td>
      <td>${escapeHtml(student.lastCompletionDate || "-")}</td>
      <td>${student.completedToday ? "是" : "否"}</td>
      <td><span class="status ${statusClass}">${escapeHtml(student.status || "-")}</span></td>
    `;
    elements.studentRows.appendChild(row);
  });
}

async function callApi(action, payload) {
  if (!ADMIN_CONFIG.syncEnabled || !ADMIN_CONFIG.apiUrl) {
    throw new Error("請先在 admin.js 填入 Google Apps Script Web App URL，並啟用管理同步。");
  }

  const response = await fetch(ADMIN_CONFIG.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload })
  });
  const result = await response.json();
  if (!result.success) throw new Error(result.message || "操作失敗");
  return result;
}

function buildSummary(rows) {
  const totalStudents = rows.length;
  const completedStudents = rows.filter((row) => Number(row.completedQuestions) === 20).length;
  const completedToday = rows.filter((row) => row.completedToday).length;
  const averageProgress = totalStudents
    ? Math.round(rows.reduce((sum, row) => sum + Number(row.progressPercentage || 0), 0) / totalStudents)
    : 0;
  return { totalStudents, completedStudents, completedToday, averageProgress };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
