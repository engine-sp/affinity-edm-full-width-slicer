# 全圖切版工具（僅能切全寬版型）— Affinity eDM 切版匯出

[English README](README.md)

在 Affinity 把全寬版型切成水平分段，匯出圖檔與可直接使用的 table 版
HTML，為 eDM（HTML 電子報）製作而生。

本工具使用 muse.ai 協同開發。

## 為什麼需要它

- Affinity 的 Export Persona 切片不會吸附參考線，腳本也讀不到切片與
  參考線位置。本工具繞過這個限制：你輸入切點 Y，其餘交給它。
- 每個切點自動吸附到 **4px 的倍數**，每段高度因此都是 4 的倍數。
  Outlook 用 Word 引擎渲染 HTML（4px 剛好等於 3pt），這樣能避免
  圖與圖之間出現白色細線。
- 每格 td 帶有取自該段左下角像素的 `bgcolor`，圖片還沒載入時
  版面也不會破相。

## 內容

- `edm-slicer-zh-Hant.js` — 繁體中文介面
- `edm-slicer-en.js` — 英文介面
- 圖片匯出到指定路徑下的 `images/` 資料夾
- HTML 檔案（`<table align="center">`，每段一列）匯出到指定路徑

## 系統需求

- Affinity by Canva 3.3 以上，已啟用腳本功能
- 僅支援全寬版型（水平分段，不支援多欄）

## 安裝

1. **啟用腳本：** Edit > Settings > Scripting（Mac：Affinity > Settings）
   → 打開 **Enable Affinity Scripting**。
2. **允許檔案存取：** 同一個 Scripting 設定頁，在 Default Permissions
   打開 **Access the file system**，並在 **File System Access** 按
   **Add** 加入你要匯出的資料夾（例如桌面）。
3. **匯入腳本：** Window > Scripting > Scripts Library → 分類選單 →
   **Import Script...** → 選擇 `.afscript` 檔。
   （若用 `.js` 原始碼：Script Editor → New Script → 貼上程式碼 →
   齒輪圖示 → 打開 **File System** → Save As...）
4. **第一次執行：** Affinity 對所有匯入的腳本都會標示未信任並顯示
   警告圖示，這是所有第三方腳本的正常行為。點一次 **Trust & Run**
   之後就不會再問。附上完整 `.js` 原始碼供檢視：它只會把圖檔與
   HTML 寫到你指定的資料夾，不連網。

## 使用方式

1. 先建立水平參考線，標出要切的位置。
2. 呼叫出參考線編輯器（View > Guides）對照位置，再從 Scripts Library
   執行「全圖切版工具」。
3. 把參考線的 Y 值由上到下抄進「切點 Y（px）」輸入框，逗號、空白
   或換行分隔都可以。
4. 設定輸出路徑、檔名前綴與匯出 preset（預設 `PNG`；preset 名稱
   跟隨 Affinity 介面語言，例如英文介面是 `JPEG (High quality)`）。
5. 按 OK。圖片在 `<輸出路徑>/images/`，HTML 在 `<輸出路徑>/`。

注意：

- 文件高度若不是 4 的倍數，最後一段也無法是 4 的倍數，腳本會警告。
  把文件高度改成 4 的倍數結果最乾淨。
- 腳本每段建立的暫時矩形會自動刪除，不會動到你的文件。

## 支援

問題與建議請使用本 repo 的 GitHub Issues。

## 授權

MIT — 可自由使用、修改與分享，詳見 [LICENSE](LICENSE)。
