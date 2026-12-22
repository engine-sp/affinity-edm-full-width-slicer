/**
 * name: eDM 分段切版匯出（4 的倍數）
 * description: 繞過不暴露給腳本的 slice 與參考線，直接分段匯出：
 *              輸入切點 Y（可直接抄參考線位置），腳本把每個切點吸附到 4 的倍數，
 *              逐段用暫時無填色矩形 + Selection Area 匯出圖片到桌面，
 *              最後產出 table 版 HTML（每段一列，高度皆為 4 的倍數，避免 Outlook 白邊）。
 * version: 0.3.0（v0.2.0 已實測成功：images 自動建立、HTML 符合需求；
 *              本版 HTML 分段排版、alt 留空、GUI 說明文字滿版分行）
 *
 * 前置：腳本需開 File System 權限，且輸出資料夾要在
 *       Settings > Scripting > File System Access 清單裡（桌面已可）。
 * 注意：文件高度若不是 4 的倍數，最後一段高度無法是 4 的倍數，會跳警告。
 */

'use strict';

const { Document, FileExportOptions, FileExportArea } = require('/document.js');
const { AddChildNodesCommandBuilder, DocumentCommand } = require('/commands.js');
const { ShapeNodeDefinition } = require('/nodes.js');
const { ShapeRectangle } = require('/shapes.js');
const { FillDescriptor } = require('/fills.js');
const { Selection } = require('/selections.js');
const { Dialog, DialogResult } = require('/dialog.js');
const { app } = require('/application.js');
const { File, Directory } = require('/fs.js');
const { Environment } = require('/environment.js');
const { NodeRenderingEngine, RasterFormat } = require('/rasterobject.js');
const { PixelReaderRGBA8 } = require('/pixelaccessor.js');

const MULTIPLE = 4;
const snapUp = (y) => Math.ceil(y / MULTIPLE) * MULTIPLE;


const PERMISSION_HINT =
  '請確認兩處權限：\n' +
  '1. Edit > Settings > Scripting：打開「訪問文件系統」，並在「文件系統訪問權限」清單加入輸出資料夾\n' +
  '2. Script Editor 面板中這支腳本的 Settings（齒輪圖示）：打開 File System';

function ensureFolder(path) {
  // Directory 的確切 API 未文件化，逐一嘗試常見入口，失敗就把可用屬性印出來
  const attempts = [
    () => Directory.create(path),
    () => Directory.createDirectory(path),
    () => Directory.createNew(path),
    () => new Directory(path).create(),
  ];
  for (const attempt of attempts) {
    try { attempt(); return true; } catch (e) { /* 試下一個 */ }
  }
  try {
    console.log('Directory 可用屬性:', Object.getOwnPropertyNames(Directory).join(', '));
  } catch (e) { /* 忽略 */ }
  return false;
}

// 取每段左下角最後一個像素的顏色（對齊舊 Photoshop 版 getDominantColor）
function makeColorSampler(doc) {
  try {
    const engine = NodeRenderingEngine.createDefault(doc.currentSpread, RasterFormat.RGBA8);
    const bitmap = engine.createCompatibleBitmap(true);
    const reader = PixelReaderRGBA8.create(bitmap);
    console.log('取色渲染尺寸:', engine.width + 'x' + engine.height);
    const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
    return (bottomY) => {
      try {
        const px = reader.readPixel(0, Math.max(0, Math.min(engine.height - 1, bottomY - 1)));
        return '#' + hex(px.r) + hex(px.g) + hex(px.b);
      } catch (e) { return '#ffffff'; }
    };
  } catch (e) {
    console.log('取色失敗，bgcolor 用白色:', e && e.message ? e.message : e);
    return () => '#ffffff';
  }
}

function parseCuts(text, docHeight) {
  const tokens = String(text || '').split(/[\s,;，；]+/).filter(Boolean);
  const values = [];
  for (const token of tokens) {
    const v = Number(token.replace(/px$/i, ''));
    if (!Number.isFinite(v)) return { error: '「' + token + '」不是數字，請檢查輸入。' };
    values.push(v);
  }
  const snapped = values.map(snapUp).filter((y) => y > 0 && y < docHeight);
  const unique = [...new Set(snapped)].sort((a, b) => a - b);
  return { values, snapped: unique };
}

function exportBand(doc, y, height, outPath, presetName) {
  const def = ShapeNodeDefinition.createDefault();
  def.shape = ShapeRectangle.create();
  def.userDescription = '__edm_band__';
  def.setBoundingRectangle({ x: 0, y, width: doc.widthPixels, height });
  const builder = AddChildNodesCommandBuilder.create();
  builder.addShapeNode(def);
  doc.executeCommand(builder.createCommand(true));

  let bandNode = null;
  for (const node of doc.layers.all) {
    if (node.descriptionInterface && node.descriptionInterface.description === '__edm_band__') {
      bandNode = node;
    }
  }
  if (!bandNode) throw new Error('暫時矩形建立失敗（y=' + y + '）');

  try {
    const sel = Selection.create(doc, bandNode);
    doc.executeCommand(DocumentCommand.createSetSelection(sel));
    const none = FillDescriptor.createNone();
    doc.executeCommand(DocumentCommand.createSetBrushFill(sel, none));
    doc.executeCommand(DocumentCommand.createSetPenFill(sel, none));
    const opts = FileExportOptions.createWithPresetName(presetName);
    const area = FileExportArea.createForSelectionArea(sel);
    doc.export(outPath, opts, area, null);
  } finally {
    doc.executeCommand(DocumentCommand.createSetSelection(Selection.create(doc, bandNode)));
    if (typeof doc.deleteSelection === 'function') doc.deleteSelection();
  }
}

function main() {
  const doc = Document.current;
  if (!doc) { alert('請先開啟文件，再執行這支腳本。'); return; }
  if (!Environment.permissions || !Environment.permissions.fileSystem) {
    alert('失敗：這支腳本沒有檔案系統權限（fileSystem: false），無法輸出圖片與 HTML。\n\n' + PERMISSION_HINT);
    return;
  }
  const W = doc.widthPixels;
  const H = doc.heightPixels;

  const dlg = Dialog.create('eDM 分段切版匯出');
  const column = dlg.addColumn();
  // 說明文字獨立成組、label 給 null 並設滿版，文字才不會被擠進輸入欄那一側
  const info = column.addGroup('說明');
  const infoLines = [
    '文件尺寸：' + W + ' x ' + H + ' px',
    '輸入切點 Y（可抄參考線位置，由上到下，逗號/空白/換行分隔），',
    '每個切點會吸附到下一個 4 的倍數，每段高度因此都是 4 的倍數。',
    '圖片輸出到指定路徑下的 images 資料夾，HTML 輸出到指定路徑。',
    '注意：路徑必須先在 Settings > Scripting 的文件系統訪問權限清單中加入，',
    '且這支腳本的齒輪 Settings 要打開 File System，否則會匯出失敗。',
  ];
  for (const line of infoLines) {
    const t = info.addStaticText(null, line);
    if (t) {
      if (typeof t.setIsFullWidth === 'function') t.setIsFullWidth();
      else t.isFullWidth = true;
    }
  }
  const group = column.addGroup('切點與輸出');
  const cutsInput = group.addTextBox('切點 Y（px）', '');
  cutsInput.isMultiLine = true;
  cutsInput.rowSpan = 4;
  const pathInput = group.addTextBox('輸出路徑', app.userDesktopPath);
  const prefixInput = group.addTextBox('檔名前綴', 'edm');
  const presetInput = group.addTextBox('匯出 preset', 'PNG');
  dlg.initialWidth = 560;
  dlg.isResizable = true;
  if (dlg.runModal() !== DialogResult.Ok) return;

  const parsed = parseCuts(cutsInput.text, H);
  if (parsed.error) { alert(parsed.error); return; }
  const prefix = String(prefixInput.text || 'edm').trim().replace(/[\\/:*?"<>|]/g, '-') || 'edm';
  const preset = String(presetInput.text || 'PNG').trim();
  const ext = /jpeg|jpg/i.test(preset) ? 'jpg' : /webp/i.test(preset) ? 'webp' : 'png';

  const boundaries = [0, ...parsed.snapped, H];
  const bands = [];
  for (let i = 0; i + 1 < boundaries.length; i++) {
    bands.push({ y: boundaries[i], height: boundaries[i + 1] - boundaries[i] });
  }

  console.log('===== eDM 分段切版匯出 =====');
  console.log('切點輸入:', parsed.values.join(', ') || '（無，整張一段）');
  console.log('吸附後切點:', parsed.snapped.join(', ') || '（無）');
  if (H % MULTIPLE !== 0) {
    console.log('警告：文件高度 ' + H + ' 不是 4 的倍數，最後一段高度 ' +
      bands[bands.length - 1].height + ' 無法是 4 的倍數。');
  }

  const outDir = String(pathInput.text || app.userDesktopPath).trim().replace(/[\\/]+$/, '');
  const imagesDir = outDir + '/images';
  const roots = Environment.fileSystemRoots || [];
  if (!roots.some((r) => outDir.toLowerCase().startsWith(String(r).toLowerCase()))) {
    alert('失敗：輸出路徑不在允許清單內：' + outDir + '\n允許的資料夾：' +
      (roots.join('、') || '（無）') + '\n\n' + PERMISSION_HINT);
    return;
  }
  if (!ensureFolder(imagesDir)) {
    console.log('警告：無法自動建立 images 資料夾，若匯出失敗請手動在輸出路徑下建立 images。');
  }
  const sampleColor = makeColorSampler(doc);
  const files = [];
  try {
    bands.forEach((band, i) => {
      const name = prefix + '-' + String(i + 1).padStart(2, '0') + '.' + ext;
      exportBand(doc, band.y, band.height, imagesDir + '/' + name, preset);
      files.push({ name, ...band, bgcolor: sampleColor(band.y + band.height) });
      console.log('已匯出 ' + name + '（y=' + band.y + ', ' + W + 'x' + band.height + '）');
    });

    const rows = files.map((f) =>
      '<tr>\n<td style="font-size:0;line-height:100%;" bgcolor="' + f.bgcolor + '">\n' +
      '<img src="images/' + f.name + '" alt="" width="' + W + '" height="' + f.height + '">\n' +
      '</td>\n</tr>').join('\n');
    const html = '<html>\n<head>\n<title>Example</title>\n</head>\n<body>\n' +
      '<table width="' + W + '" cellpadding="0" cellspacing="0" align="center">\n' +
      rows + '\n</table>\n</body>\n</html>\n';
    const htmlName = prefix + '.html';
    const wf = File.create(outDir + '/' + htmlName, 'w');
    wf.writeString(html);
    wf.close();
    console.log('已產出 ' + htmlName);

    alert('完成：匯出 ' + files.length + ' 段圖片到 ' + imagesDir + '，' + htmlName + ' 到 ' + outDir + '。\n' +
      files.map((f) => f.name + '（' + W + 'x' + f.height + '）').join('\n') +
      (H % MULTIPLE !== 0 ? '\n\n注意：文件高度不是 4 的倍數，最後一段高度不是 4 的倍數。' : ''));
  } catch (e) {
    alert('匯出中斷：' + (e && e.message ? e.message : e) +
      '\n已完成的段數：' + files.length + '。請把 Log 貼回給 Muse。');
  }
}

main();
