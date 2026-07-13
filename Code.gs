const ACTIONS = {
  CREATE_STUDENT: "createStudent",
  UPDATE_PROGRESS: "updateProgress",
  GET_STUDENT: "getStudent",
  VERIFY_ADMIN: "verifyAdmin",
  LIST_STUDENTS: "listStudents"
};

const HEADERS = [
  "Student ID",
  "Display Name",
  "Completed Questions",
  "Progress Percentage",
  "Last Completed Range",
  "Last Completion Date",
  "Last Updated At",
  "Completed Today",
  "Status",
  "Final Completion Date"
];

function doPost(e) {
  try {
    const payload = parsePayload(e);
    return jsonResponse(routeAction(payload));
  } catch (error) {
    return jsonResponse({
      success: false,
      errorCode: error.code || "SERVER_ERROR",
      message: error.safeMessage || "操作失敗，請稍後再試。"
    });
  }
}

function doGet(e) {
  return doPost(e);
}

function initializeMarathonProgressApp() {
  const props = PropertiesService.getScriptProperties();
  const sheetId = props.getProperty("SHEET_ID");
  const adminPassword = props.getProperty("ADMIN_PASSWORD");
  const sheetName = props.getProperty("SHEET_NAME") || "Student Progress";

  if (!sheetId) throw new Error("Missing Script Property: SHEET_ID");
  if (!adminPassword) throw new Error("Missing Script Property: ADMIN_PASSWORD");

  const sheet = getSheet();
  const firstRow = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  const needsHeaders = HEADERS.some((header, index) => firstRow[index] !== header);
  if (needsHeaders) {
    sheet.clear();
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }

  props.setProperty("SHEET_NAME", sheetName);
}

function routeAction(payload) {
  switch (payload.action) {
    case ACTIONS.CREATE_STUDENT:
      return createStudent(payload);
    case ACTIONS.UPDATE_PROGRESS:
      return updateProgress(payload);
    case ACTIONS.GET_STUDENT:
      return getStudent(payload);
    case ACTIONS.VERIFY_ADMIN:
      verifyAdminPassword(payload.password);
      return success({}, "Admin verified.");
    case ACTIONS.LIST_STUDENTS:
      verifyAdminPassword(payload.password);
      return listStudents();
    default:
      throw publicError("INVALID_ACTION", "不支援的操作。");
  }
}

function createStudent(payload) {
  const displayName = normalizeName(payload.displayName);
  if (!displayName) throw publicError("INVALID_NAME", "姓名不可為空。");

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    const studentId = nextStudentId(sheet);
    const now = nowString();
    const row = [
      studentId,
      displayName,
      0,
      "0%",
      "",
      "",
      now,
      false,
      "尚未開始",
      ""
    ];
    sheet.appendRow(row);
    return success({
      studentId: studentId,
      displayName: displayName,
      completedQuestions: 0
    }, "Student created.");
  } finally {
    lock.releaseLock();
  }
}

function updateProgress(payload) {
  const studentId = String(payload.studentId || "").trim();
  const displayName = normalizeName(payload.displayName);
  const completedQuestions = Number(payload.completedQuestions);
  const lastCompletionDate = String(payload.lastCompletionDate || "").trim();
  const lastCompletedRange = String(payload.lastCompletedRange || "").trim();

  validateStudentId(studentId);
  if (!displayName) throw publicError("INVALID_NAME", "姓名不可為空。");
  validateProgressValue(completedQuestions);
  validateDate(lastCompletionDate);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    const rowNumber = findStudentRow(sheet, studentId);
    if (!rowNumber) throw publicError("STUDENT_NOT_FOUND", "找不到學生紀錄。");

    const current = rowToObject(sheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0]);
    const previousCompleted = Number(current.completedQuestions || 0);
    const previousDate = String(current.lastCompletionDate || "");

    if (completedQuestions < previousCompleted) {
      throw publicError("INVALID_PROGRESS", "完成題數不可低於原本紀錄。");
    }
    if (completedQuestions - previousCompleted > 5) {
      throw publicError("INVALID_PROGRESS", "每次最多只能增加 5 題。");
    }
    if (completedQuestions > previousCompleted && previousDate === lastCompletionDate) {
      throw publicError("DUPLICATE_DAY", "同一天不可重複增加進度。");
    }

    const finalCompletionDate = completedQuestions === 20
      ? (current.finalCompletionDate || lastCompletionDate)
      : "";
    const completedToday = lastCompletionDate === todayString();
    const status = statusFor(completedQuestions, completedToday);
    const row = [
      studentId,
      displayName,
      completedQuestions,
      progressFor(completedQuestions),
      lastCompletedRange,
      lastCompletionDate,
      nowString(),
      completedToday,
      status,
      finalCompletionDate
    ];
    sheet.getRange(rowNumber, 1, 1, HEADERS.length).setValues([row]);
    return success(objectForClient(rowToObject(row)), "Progress updated.");
  } finally {
    lock.releaseLock();
  }
}

function getStudent(payload) {
  const studentId = String(payload.studentId || "").trim();
  validateStudentId(studentId);

  const sheet = getSheet();
  const rowNumber = findStudentRow(sheet, studentId);
  if (!rowNumber) throw publicError("STUDENT_NOT_FOUND", "找不到學生紀錄。");

  const student = rowToObject(sheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0]);
  return success(objectForClient(student), "Student loaded.");
}

function listStudents() {
  const sheet = getSheet();
  const values = getDataRows(sheet);
  const students = values.map(function(row) {
    return objectForClient(rowToObject(row));
  });

  return success({
    students: students,
    summary: summaryFor(students)
  }, "Students loaded.");
}

function verifyAdminPassword(password) {
  const saved = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (!saved || String(password || "") !== saved) {
    throw publicError("UNAUTHORIZED", "管理密碼不正確。");
  }
}

function getSheet() {
  const props = PropertiesService.getScriptProperties();
  const sheetId = props.getProperty("SHEET_ID");
  const sheetName = props.getProperty("SHEET_NAME") || "Student Progress";
  if (!sheetId) throw publicError("CONFIG_ERROR", "後端尚未完成設定。");

  const spreadsheet = SpreadsheetApp.openById(sheetId);
  return spreadsheet.getSheetByName(sheetName) || spreadsheet.insertSheet(sheetName);
}

function parsePayload(e) {
  if (e && e.postData && e.postData.contents) {
    return JSON.parse(e.postData.contents);
  }
  return (e && e.parameter) || {};
}

function nextStudentId(sheet) {
  const rows = getDataRows(sheet);
  let maxNumber = 0;
  rows.forEach(function(row) {
    const id = String(row[0] || "");
    const match = id.match(/^S(\d+)$/);
    if (match) maxNumber = Math.max(maxNumber, Number(match[1]));
  });
  return "S" + String(maxNumber + 1).padStart(3, "0");
}

function findStudentRow(sheet, studentId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let index = 0; index < ids.length; index += 1) {
    if (String(ids[index][0]) === studentId) return index + 2;
  }
  return 0;
}

function getDataRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
}

function rowToObject(row) {
  return {
    studentId: row[0],
    displayName: row[1],
    completedQuestions: Number(row[2] || 0),
    progressPercentage: Number(String(row[3] || "0").replace("%", "")),
    lastCompletedRange: row[4],
    lastCompletionDate: formatSheetDate(row[5]),
    lastUpdatedAt: row[6],
    completedToday: row[7] === true || row[7] === "TRUE" || row[7] === "true",
    status: row[8],
    finalCompletionDate: formatSheetDate(row[9])
  };
}

function objectForClient(student) {
  return {
    studentId: student.studentId,
    displayName: student.displayName,
    completedQuestions: student.completedQuestions,
    progressPercentage: student.progressPercentage,
    lastCompletedRange: student.lastCompletedRange,
    lastCompletionDate: student.lastCompletionDate,
    lastUpdatedAt: student.lastUpdatedAt,
    completedToday: student.completedToday,
    status: student.status,
    finalCompletionDate: student.finalCompletionDate
  };
}

function summaryFor(students) {
  const totalStudents = students.length;
  const completedStudents = students.filter(function(student) {
    return Number(student.completedQuestions) === 20;
  }).length;
  const completedToday = students.filter(function(student) {
    return student.completedToday;
  }).length;
  const averageProgress = totalStudents
    ? Math.round(students.reduce(function(sum, student) {
        return sum + Number(student.progressPercentage || 0);
      }, 0) / totalStudents)
    : 0;

  return {
    totalStudents: totalStudents,
    completedStudents: completedStudents,
    completedToday: completedToday,
    averageProgress: averageProgress
  };
}

function statusFor(completedQuestions, completedToday) {
  if (completedQuestions === 0) return "尚未開始";
  if (completedQuestions === 20) return "已完成";
  if (completedToday) return "今日已完成";
  if (completedQuestions < expectedProgressByToday()) return "進度落後";
  return "進行中";
}

function expectedProgressByToday() {
  const today = todayString();
  if (today <= "2026-07-13") return 0;
  if (today === "2026-07-14") return 5;
  if (today === "2026-07-15") return 10;
  if (today === "2026-07-16") return 15;
  if (today >= "2026-07-17") return 20;
  return 0;
}

function progressFor(completedQuestions) {
  return String(Math.round((completedQuestions / 20) * 100)) + "%";
}

function validateStudentId(studentId) {
  if (!studentId) throw publicError("INVALID_STUDENT_ID", "Student ID 不可為空。");
  if (!/^S\d{3,}$/.test(studentId)) throw publicError("INVALID_STUDENT_ID", "Student ID 格式不正確。");
}

function validateProgressValue(value) {
  if ([0, 5, 10, 15, 20].indexOf(value) === -1) {
    throw publicError("INVALID_PROGRESS", "完成題數只能是 0、5、10、15、20。");
  }
}

function validateDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw publicError("INVALID_DATE", "日期格式不正確。");
  }
}

function normalizeName(name) {
  const value = String(name || "").trim();
  if (value.length < 1 || value.length > 30) return "";
  if (!/[\p{L}\p{N}]/u.test(value)) return "";
  return value;
}

function todayString() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
}

function nowString() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm");
}

function formatSheetDate(value) {
  if (!value) return "";
  if (Object.prototype.toString.call(value) === "[object Date]") {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(value);
}

function publicError(code, message) {
  const error = new Error(message);
  error.code = code;
  error.safeMessage = message;
  return error;
}

function success(data, message) {
  return {
    success: true,
    data: data || {},
    message: message || "OK"
  };
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
