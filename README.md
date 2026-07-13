# 初級受印考試準備馬拉松

這是一個適合手機使用的單頁背題小遊戲，並加入簡單版學生進度同步與管理頁面。

## 檔案

- `index.html`：學生遊戲頁面
- `styles.css`：學生遊戲樣式
- `app.js`：學生遊戲互動與同步
- `admin.html`：管理頁面
- `admin.css`：管理頁面樣式
- `admin.js`：管理頁面互動
- `Code.gs`：Google Apps Script 後端

## 建立 Google Sheet

1. 到 Google Drive 建立一個新的 Google Sheet。
2. 將試算表命名為容易辨識的名稱，例如 `Exam Marathon Progress`。
3. 複製網址中的 Sheet ID。

Sheet 欄位會由 `initializeMarathonProgressApp()` 自動建立，不需要手動輸入。

主要工作表名稱預設為：

```text
Student Progress
```

欄位包含：

```text
Student ID
Display Name
Completed Questions
Progress Percentage
Last Completed Range
Last Completion Date
Last Updated At
Completed Today
Status
Final Completion Date
```

## 建立 Google Apps Script 專案

1. 開啟剛建立的 Google Sheet。
2. 選擇「擴充功能」→「Apps Script」。
3. 將 `Code.gs` 的內容貼到 Apps Script 專案中的 `Code.gs`。
4. 儲存專案。

## 設定 Script Properties

在 Apps Script 左側選單進入「專案設定」，找到「Script Properties」，新增：

```text
SHEET_ID = 你的 Google Sheet ID
SHEET_NAME = Student Progress
ADMIN_PASSWORD = 你自己設定的管理密碼
```

管理密碼不要放在 `admin.js`、`admin.html` 或任何可公開讀取的前端檔案中。

## 初始化工作表

1. 在 Apps Script 編輯器上方選擇函式 `initializeMarathonProgressApp`。
2. 按下「執行」。
3. 第一次執行時依畫面授權。
4. 回到 Google Sheet，確認已建立 `Student Progress` 工作表與欄位。

## 部署 Web App

1. 在 Apps Script 點選「部署」→「新增部署作業」。
2. 類型選擇「網頁應用程式」。
3. 執行身分選擇「我」。
4. 存取權限選擇「任何人」。
5. 按下部署並複製 Web App URL。

這樣學生不需要登入 Google，也可以提交進度到你的 Sheet。

## 填入前端設定

在 `app.js` 中修改：

```js
const CONFIG = {
  apiUrl: "貼上你的 Google Apps Script Web App URL",
  syncEnabled: true,
  ...
};
```

在 `admin.js` 中修改：

```js
const ADMIN_CONFIG = {
  apiUrl: "貼上你的 Google Apps Script Web App URL",
  syncEnabled: true
};
```

## 測試學生流程

1. 開啟 `index.html`。
2. 第一次使用時輸入姓名或暱稱。
3. 確認後，後端會自動建立 Student ID，例如 `S001`。
4. 按下「我今天的 5 題背完了！」。
5. 回到 Google Sheet，確認同一位學生只更新同一列。

兩位學生即使輸入相同姓名，也會建立不同 Student ID。

如果你在 2026 年 7 月 14 日以前測試，完成按鈕會依正式規則停用。可以在網址後面加上測試日期：

```text
index.html?date=2026-07-14
```

測完後移除 `?date=2026-07-14`，網頁就會恢復使用裝置本地日期。

## 預覽每個階段畫面

可以用預覽模式直接查看不同進度畫面。預覽模式不會建立學生、不會儲存 localStorage，也不會同步到 Google Sheet。

最簡單的方式是開啟：

```text
preview.html
```

打開後直接點選想看的階段即可。

```text
index.html?preview=1&date=2026-07-14&progress=0
index.html?preview=1&date=2026-07-14&progress=5
index.html?preview=1&date=2026-07-15&progress=10
index.html?preview=1&date=2026-07-16&progress=15
index.html?preview=1&date=2026-07-17&progress=20&finish=1
index.html?preview=1&date=2026-07-18&progress=20
```

## 測試管理頁面

1. 開啟 `admin.html`。
2. 輸入 Script Properties 中設定的 `ADMIN_PASSWORD`。
3. 驗證成功後，應能看到學生總數、已完成人數、今天已完成人數、平均進度。
4. 測試姓名搜尋、Student ID 搜尋、狀態篩選和重新整理。

學生端不會顯示管理入口，也不會讀取完整學生名單。

## localStorage 與更換裝置限制

Student ID 會儲存在學生目前裝置的瀏覽器 localStorage。

如果學生更換手機、更換瀏覽器、使用無痕模式或清除瀏覽器資料，系統可能無法辨識原本身分，並建立新的 Student ID。

第一版沒有學生登入密碼，也沒有跨裝置恢復功能。

學生端底部的「這不是我／更換使用者」只會清除這台裝置上的本機身分，不會刪除 Google Sheet 中原本的資料。

## 網路中斷處理

如果學生完成 5 題時同步失敗：

- 本機進度仍會保存。
- 當天不會因為同步失敗而可以重複完成。
- 待同步資料會保留在 localStorage。
- 重新開啟頁面、重新整理頁面或網路恢復時會再次嘗試同步。

## 更新 Google Apps Script 部署版本

每次修改 `Code.gs` 後：

1. 儲存 Apps Script。
2. 點選「部署」→「管理部署作業」。
3. 選擇原本的 Web App 部署。
4. 建立新版本並更新部署。

如果沒有更新部署版本，前端可能仍會連到舊的後端程式。
