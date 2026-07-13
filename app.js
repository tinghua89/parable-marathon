const CONFIG = {
  apiUrl: "https://script.google.com/macros/s/AKfycbx2xPlulsIAEIPwQZBeqSKqFIIiCAh3ZBcI4obfn-vGcLTs9JUHKW-Z-ClEIKVTyqOe/exec",
  syncEnabled: true,
  storageKey: "exam-marathon-2026",
  pendingSyncKey: "exam-marathon-2026-pending-sync",
  syncFailText: "進度已儲存在這台裝置，恢復連線後會再次同步。",
  syncSuccessText: "進度已成功記錄。"
};

const EXAM_DATE = "2026-07-18";
const START_DATE = "2026-07-14";
const END_STUDY_DATE = "2026-07-17";
const ranges = ["第 1–5 題", "第 6–10 題", "第 11–15 題", "第 16–20 題"];
const stageMessages = {
  5: "太棒了，你已經跨出第一步！每天前進一點，就會離終點越來越近。",
  10: "已經完成一半了！你的努力正在累積，繼續保持！",
  15: "只剩最後 5 題！你已經跑到最後一段了，不要放棄！",
  20: "恭喜完成全部 20 題！你已經抵達終點，相信考試也能100分，成為受印的人吧"
};
const shortCheers = [
  "今天的努力不會白費！",
  "穩穩前進，你做得到！",
  "又離終點更近一步了！",
  "保持節奏，繼續加油！",
  "每完成一題，都是在增加考試的信心！"
];
const urlParams = new URLSearchParams(window.location.search);
const PREVIEW_MODE = urlParams.get("preview") === "1";

const elements = {
  nameGate: document.querySelector("#nameGate"),
  gameView: document.querySelector("#gameView"),
  previewBadge: document.querySelector("#previewBadge"),
  displayNameInput: document.querySelector("#displayNameInput"),
  nameError: document.querySelector("#nameError"),
  createStudentButton: document.querySelector("#createStudentButton"),
  createStatus: document.querySelector("#createStatus"),
  progressText: document.querySelector("#progressText"),
  todayRange: document.querySelector("#todayRange"),
  countdownText: document.querySelector("#countdownText"),
  dateLine: document.querySelector("#dateLine"),
  trackFill: document.querySelector("#trackFill"),
  runner: document.querySelector("#runner"),
  runnerImage: document.querySelector(".runner-image"),
  statusTitle: document.querySelector("#statusTitle"),
  mainMessage: document.querySelector("#mainMessage"),
  encouragementText: document.querySelector("#encouragementText"),
  syncStatus: document.querySelector("#syncStatus"),
  completeButton: document.querySelector("#completeButton"),
  switchUserButton: document.querySelector("#switchUserButton"),
  finishOverlay: document.querySelector("#finishOverlay"),
  closeFinishButton: document.querySelector("#closeFinishButton"),
  finalDate: document.querySelector("#finalDate"),
  celebrationLayer: document.querySelector("#celebrationLayer")
};

let state = loadState();

init();

function init() {
  elements.dateLine.textContent = `目前日期：${formatDisplayDate(todayString())}`;
  elements.createStudentButton.addEventListener("click", createStudent);
  elements.completeButton.addEventListener("click", completeToday);
  elements.switchUserButton.addEventListener("click", switchUser);
  elements.closeFinishButton.addEventListener("click", () => {
    elements.finishOverlay.hidden = true;
  });
  verifyRunnerImage();
  window.addEventListener("online", retryPendingSync);

  if (PREVIEW_MODE) {
    state = buildPreviewState();
    elements.previewBadge.hidden = false;
    elements.nameGate.hidden = true;
    elements.gameView.hidden = false;
    elements.switchUserButton.hidden = true;
    render();
    elements.syncStatus.textContent = "預覽模式中，這個畫面不會儲存或同步資料。";
    if (urlParams.get("celebrate") === "1") {
      window.setTimeout(() => previewCelebration(), 350);
    }
    return;
  }

  if (!state.studentId || !state.displayName) {
    elements.nameGate.hidden = false;
    elements.gameView.hidden = true;
  } else {
    elements.nameGate.hidden = true;
    elements.gameView.hidden = false;
    render();
    retryPendingSync();
    refreshOwnProgress();
  }
}

function verifyRunnerImage() {
  if (!elements.runnerImage) return;
  elements.runnerImage.addEventListener("error", () => {
    elements.syncStatus.textContent = "綿羊圖片載入失敗，請確認 assets/sheep.png 是否存在。";
  });
}

function previewCelebration() {
  const completed = clampProgress(state.completedQuestions);
  elements.runner.classList.remove("is-running");
  requestAnimationFrame(() => elements.runner.classList.add("is-running"));
  celebrate(completed === 20);
}

function buildPreviewState() {
  const progress = normalizePreviewProgress(urlParams.get("progress"));
  const today = todayString();
  const range = progress > 0 ? ranges[progress / 5 - 1] : "";

  return {
    studentId: "PREVIEW",
    displayName: "預覽學生",
    completedQuestions: progress,
    lastCompletedRange: range,
    lastCompletionDate: progress > 0 ? today : "",
    finalCompletionDate: progress === 20 ? today : "",
    finishAnimationPlayed: urlParams.get("finish") !== "1"
  };
}

function normalizePreviewProgress(value) {
  const number = Number(value || 0);
  if ([0, 5, 10, 15, 20].includes(number)) return number;
  return 0;
}

function loadState() {
  const fallback = {
    studentId: "",
    displayName: "",
    completedQuestions: 0,
    lastCompletedRange: "",
    lastCompletionDate: "",
    finalCompletionDate: "",
    finishAnimationPlayed: false
  };

  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(CONFIG.storageKey) || "{}") };
  } catch {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(CONFIG.storageKey, JSON.stringify(state));
}

function validName(name) {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= 30 && /[\p{L}\p{N}]/u.test(trimmed);
}

async function createStudent() {
  const displayName = elements.displayNameInput.value.trim();
  elements.nameError.textContent = "";
  elements.createStatus.textContent = "";

  if (!validName(displayName)) {
    elements.nameError.textContent = "請輸入 1–30 個字，且不能只有空白或符號。";
    return;
  }

  if (!confirm(`你的名字是「${displayName}」，確認後將使用這個名稱記錄進度。`)) return;

  elements.createStudentButton.disabled = true;

  try {
    const response = await callApi("createStudent", { displayName });
    const studentId = response?.data?.studentId || `LOCAL-${Date.now()}`;
    state = {
      ...state,
      studentId,
      displayName,
      completedQuestions: Number(response?.data?.completedQuestions || 0)
    };
    clearPendingSync();
    saveState();
    elements.nameGate.hidden = true;
    elements.gameView.hidden = false;
    render();
    elements.syncStatus.textContent = "";
  } catch (error) {
    elements.createStatus.textContent = CONFIG.syncEnabled
      ? "目前無法建立線上紀錄，請確認網路後再試一次。"
      : "目前無法建立紀錄，請稍後再試。";
  } finally {
    elements.createStudentButton.disabled = false;
  }
}

function render() {
  const today = todayString();
  const completed = clampProgress(state.completedQuestions);
  const nextIndex = Math.min(completed / 5, 3);
  const percent = completed / 20;
  const canComplete = canCompleteToday(today, completed);
  const completedToday = state.lastCompletionDate === today;

  elements.progressText.textContent = `${completed} / 20 題`;
  elements.todayRange.textContent = completed >= 20 ? "全部完成" : ranges[nextIndex];
  elements.countdownText.textContent = countdownText(today);
  elements.trackFill.style.width = `${percent * 100}%`;
  elements.runner.style.left = `${4 + percent * 90}%`;
  elements.completeButton.disabled = !canComplete;
  elements.completeButton.textContent = completed >= 20 ? "20 題全部完成！" : "我今天的 5 題背完了！";

  if (today < START_DATE) {
    setMessage("馬拉松挑戰即將開始！", "7 月 14 日開始，每天完成 5 題，向終點前進！");
  } else if (today === EXAM_DATE) {
    if (completed >= 20) {
      setMessage("今天正式考試！", "你已經完成全部準備，帶著信心出發吧！");
    } else {
      setMessage("今天正式考試！", "今天是考試日，先深呼吸，把已經準備好的內容好好發揮出來。");
    }
  } else if (today > EXAM_DATE) {
    setMessage("這次挑戰已經結束。", "最後進度會保留在這台裝置上，謝謝你的努力。");
  } else if (completed >= 20) {
    setMessage("闖關成功！", stageMessages[20]);
  } else if (completedToday) {
    setMessage("今天的 5 題已完成！", "明天繼續前進。");
  } else if (isBehind(today, completed)) {
    setMessage("進度稍微落後也沒關係", "目前進度稍微落後也沒關係，今天先完成下一組 5 題！");
  } else {
    setMessage("今天先完成下一段", `今天先完成${ranges[nextIndex]}。`);
  }

  if (completed >= 20 && today === EXAM_DATE) {
    elements.encouragementText.hidden = false;
    elements.encouragementText.textContent = "一起成為受印的神的家人";
  } else {
    elements.encouragementText.hidden = completed >= 20;
    elements.encouragementText.textContent = completed > 0 ? stageMessages[completed] || randomCheer() : randomCheer();
  }

  if (completed >= 20) {
    elements.finalDate.textContent = `完成日期：${formatDisplayDate(state.finalCompletionDate || state.lastCompletionDate || today)}`;
    elements.finishOverlay.hidden = state.finishAnimationPlayed;
  } else {
    elements.finishOverlay.hidden = true;
  }
}

function setMessage(title, message) {
  elements.statusTitle.textContent = title;
  elements.mainMessage.textContent = message;
}

async function completeToday() {
  const today = todayString();
  const before = clampProgress(state.completedQuestions);
  if (!canCompleteToday(today, before)) return;

  const after = Math.min(before + 5, 20);
  state.completedQuestions = after;
  state.lastCompletedRange = ranges[after / 5 - 1];
  state.lastCompletionDate = today;
  if (after === 20) state.finalCompletionDate = today;

  if (PREVIEW_MODE) {
    elements.runner.classList.remove("is-running");
    requestAnimationFrame(() => elements.runner.classList.add("is-running"));
    celebrate(after === 20);
    render();
    elements.syncStatus.textContent = "預覽模式中，這個畫面不會儲存或同步資料。";
    return;
  }

  saveState();

  elements.runner.classList.remove("is-running");
  requestAnimationFrame(() => elements.runner.classList.add("is-running"));
  celebrate(after === 20);
  render();

  const payload = buildPayload();
  try {
    await callApi("updateProgress", payload);
    elements.syncStatus.textContent = CONFIG.syncSuccessText;
    clearPendingSync();
  } catch (error) {
    queuePendingSync(payload);
    elements.syncStatus.textContent = CONFIG.syncFailText;
  }

  if (after === 20 && !state.finishAnimationPlayed) {
    setTimeout(() => {
      state.finishAnimationPlayed = true;
      saveState();
    }, 2200);
  }
}

function buildPayload() {
  const today = todayString();
  return {
    studentId: state.studentId,
    displayName: state.displayName,
    completedQuestions: clampProgress(state.completedQuestions),
    lastCompletedRange: state.lastCompletedRange,
    lastCompletionDate: state.lastCompletionDate,
    lastUpdatedAt: localTimestamp(),
    completedToday: state.lastCompletionDate === today,
    isCompleted: clampProgress(state.completedQuestions) === 20
  };
}

function canCompleteToday(today, completed) {
  return today >= START_DATE &&
    today <= END_STUDY_DATE &&
    completed < 20 &&
    state.lastCompletionDate !== today;
}

function isBehind(today, completed) {
  const expected = { "2026-07-14": 5, "2026-07-15": 10, "2026-07-16": 15, "2026-07-17": 20 };
  return expected[today] && completed < expected[today] - 5;
}

function countdownText(today) {
  if (today === EXAM_DATE) return "今天正式考試";
  const days = daysBetween(today, EXAM_DATE);
  if (days > 0) return `距離考試還有 ${days} 天`;
  return "考試已結束";
}

async function refreshOwnProgress() {
  if (PREVIEW_MODE) return;
  if (!CONFIG.syncEnabled || !CONFIG.apiUrl || state.studentId.startsWith("LOCAL-")) return;
  try {
    const response = await callApi("getStudent", { studentId: state.studentId });
    if (response?.data?.studentId) {
      state = { ...state, ...normalizeRemoteStudent(response.data) };
      saveState();
      render();
    }
  } catch {
    elements.syncStatus.textContent = "目前無法讀取線上進度，先顯示這台裝置的資料。";
  }
}

async function retryPendingSync() {
  if (PREVIEW_MODE) return;
  const pending = getPendingSync();
  if (!pending || !CONFIG.syncEnabled || !CONFIG.apiUrl) return;
  if (!/^S\d{3,}$/.test(String(pending.studentId || ""))) return;
  if (Number(pending.completedQuestions || 0) <= 0) {
    clearPendingSync();
    return;
  }

  try {
    await callApi("updateProgress", pending);
    clearPendingSync();
    elements.syncStatus.textContent = CONFIG.syncSuccessText;
  } catch {
    elements.syncStatus.textContent = CONFIG.syncFailText;
  }
}

async function callApi(action, payload) {
  if (!CONFIG.syncEnabled || !CONFIG.apiUrl) {
    if (action === "createStudent") {
      return { success: true, data: { studentId: `LOCAL-${Date.now()}`, completedQuestions: 0 } };
    }
    return { success: true, data: {} };
  }

  const response = await fetch(CONFIG.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload })
  });
  const result = await response.json();
  if (!result.success) throw new Error(result.message || "同步失敗");
  return result;
}

function queuePendingSync(payload) {
  localStorage.setItem(CONFIG.pendingSyncKey, JSON.stringify(payload));
}

function getPendingSync() {
  try {
    return JSON.parse(localStorage.getItem(CONFIG.pendingSyncKey) || "null");
  } catch {
    return null;
  }
}

function clearPendingSync() {
  localStorage.removeItem(CONFIG.pendingSyncKey);
}

function switchUser() {
  if (!confirm("確定要更換使用者嗎？這只會清除這台裝置上的登入資料，不會刪除原本的進度紀錄。")) return;
  localStorage.removeItem(CONFIG.storageKey);
  localStorage.removeItem(CONFIG.pendingSyncKey);
  state = loadState();
  elements.gameView.hidden = true;
  elements.nameGate.hidden = false;
  elements.displayNameInput.value = "";
}

function celebrate(isFinal) {
  const items = isFinal ? ["⭐", "✨", "🎉", "🏅", "🎊"] : ["⭐", "✨", "🎉"];
  const count = isFinal ? 42 : 18;
  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement("span");
    spark.className = "spark";
    spark.textContent = items[Math.floor(Math.random() * items.length)];
    spark.style.left = `${Math.random() * 100}%`;
    spark.style.animationDelay = `${Math.random() * 420}ms`;
    elements.celebrationLayer.appendChild(spark);
    setTimeout(() => spark.remove(), 1800);
  }
  playTone(isFinal);
}

function playTone(isFinal) {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioContext();
    const notes = isFinal ? [523, 659, 784, 1046] : [523, 659, 784];
    notes.forEach((frequency, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = frequency;
      osc.type = "triangle";
      gain.gain.setValueAtTime(0.001, ctx.currentTime + index * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + index * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + index * 0.11 + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + index * 0.11);
      osc.stop(ctx.currentTime + index * 0.11 + 0.2);
    });
  } catch {
    // Sound is optional; animation still confirms completion.
  }
}

function normalizeRemoteStudent(data) {
  return {
    studentId: data.studentId,
    displayName: data.displayName,
    completedQuestions: clampProgress(Number(data.completedQuestions || 0)),
    lastCompletedRange: data.lastCompletedRange || "",
    lastCompletionDate: data.lastCompletionDate || "",
    finalCompletionDate: data.finalCompletionDate || ""
  };
}

function clampProgress(value) {
  return Math.min(20, Math.max(0, Number(value) || 0));
}

function todayString() {
  const testingDate = urlParams.get("date");
  if (/^\d{4}-\d{2}-\d{2}$/.test(testingDate || "")) return testingDate;

  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function localTimestamp() {
  const date = new Date();
  const time = date.toTimeString().slice(0, 5);
  return `${todayString()} ${time}`;
}

function formatDisplayDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${Number(month)} 月 ${Number(day)} 日`;
}

function daysBetween(from, to) {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  return Math.round((end - start) / 86400000);
}

function randomCheer() {
  return shortCheers[Math.floor(Math.random() * shortCheers.length)];
}
