/**
 * name: Full-Width Slice Exporter for eDM (multiples of 4px)
 * description: Slices a full-width design into horizontal bands and exports
 *              the images plus a table-based HTML file. Enter cut Y positions
 *              (copy them from your horizontal guides); each cut is snapped
 *              up to a multiple of 4px so every band height is a multiple
 *              of 4, which prevents white hairlines in Outlook.
 * version: 0.3.0 (English edition; functionally identical to the zh-Hant build)
 *
 * Requirements: this script needs File System permission, and the output
 *               folder must be allowed under Settings > Scripting >
 *               File System Access.
 * Note: if the document height is not a multiple of 4, the last band
 *       cannot be either; the script warns you.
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
  'Please check both permission settings:\n' +
  '1. Edit > Settings > Scripting: turn on "Access the file system" and add the output folder under "File System Access"\n' +
  '2. The Settings of this script (gear icon) in the Script Editor panel: turn on File System';

function ensureFolder(path) {
  // The exact Directory API is undocumented; try the common entry points
  const attempts = [
    () => Directory.create(path),
    () => Directory.createDirectory(path),
    () => Directory.createNew(path),
    () => new Directory(path).create(),
  ];
  for (const attempt of attempts) {
    try { attempt(); return true; } catch (e) { /* try next */ }
  }
  try {
    console.log('Directory properties:', Object.getOwnPropertyNames(Directory).join(', '));
  } catch (e) { /* ignore */ }
  return false;
}

// Sample the bottom-left pixel of each band for the td bgcolor
function makeColorSampler(doc) {
  try {
    const engine = NodeRenderingEngine.createDefault(doc.currentSpread, RasterFormat.RGBA8);
    const bitmap = engine.createCompatibleBitmap(true);
    const reader = PixelReaderRGBA8.create(bitmap);
    console.log('Colour sampling render size:', engine.width + 'x' + engine.height);
    const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
    return (bottomY) => {
      try {
        const px = reader.readPixel(0, Math.max(0, Math.min(engine.height - 1, bottomY - 1)));
        return '#' + hex(px.r) + hex(px.g) + hex(px.b);
      } catch (e) { return '#ffffff'; }
    };
  } catch (e) {
    console.log('Colour sampling failed, bgcolor falls back to white:', e && e.message ? e.message : e);
    return () => '#ffffff';
  }
}

function parseCuts(text, docHeight) {
  const tokens = String(text || '').split(/[\s,;，；]+/).filter(Boolean);
  const values = [];
  for (const token of tokens) {
    const v = Number(token.replace(/px$/i, ''));
    if (!Number.isFinite(v)) return { error: '"' + token + '" is not a number. Please check your input.' };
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
  if (!bandNode) throw new Error('Failed to create the temporary rectangle (y=' + y + ')');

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
  if (!doc) { alert('Please open a document first, then run this script.'); return; }
  if (!Environment.permissions || !Environment.permissions.fileSystem) {
    alert('Failed: this script has no file system permission (fileSystem: false), so it cannot write images or HTML.\n\n' + PERMISSION_HINT);
    return;
  }
  const W = doc.widthPixels;
  const H = doc.heightPixels;

  const dlg = Dialog.create('Full-Width Slice Exporter');
  const column = dlg.addColumn();
  // Description lines: null label + full width, so text is not squeezed into the input column
  const info = column.addGroup('About');
  const infoLines = [
    'Document size: ' + W + ' x ' + H + ' px',
    'Enter cut Y positions (copy them from your guides, top to bottom,',
    'separated by commas, spaces or new lines). Each cut is snapped up',
    'to a multiple of 4px, so every band height is a multiple of 4.',
    'Images go to an images folder inside the output path; the HTML',
    'file goes to the output path itself. The output folder must be',
  ];
  for (const line of infoLines) {
    const t = info.addStaticText(null, line);
    if (t) {
      if (typeof t.setIsFullWidth === 'function') t.setIsFullWidth();
      else t.isFullWidth = true;
    }
  }
  infoLines.push('allowed under Settings > Scripting > File System Access, and',
    'File System must be on in this script\'s gear Settings.');
  const group = column.addGroup('Cuts and output');
  const cutsInput = group.addTextBox('Cut Y positions (px)', '');
  cutsInput.isMultiLine = true;
  cutsInput.rowSpan = 4;
  const pathInput = group.addTextBox('Output path', app.userDesktopPath);
  const prefixInput = group.addTextBox('File name prefix', 'edm');
  const presetInput = group.addTextBox('Export preset', 'PNG');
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

  console.log('===== Full-Width Slice Exporter =====');
  console.log('Cut input:', parsed.values.join(', ') || '(none, whole document as one band)');
  console.log('Snapped cuts:', parsed.snapped.join(', ') || '(none)');
  if (H % MULTIPLE !== 0) {
    console.log('Warning: document height ' + H + ' is not a multiple of 4; ' +
      'the last band height ' + bands[bands.length - 1].height + ' cannot be either.');
  }

  const outDir = String(pathInput.text || app.userDesktopPath).trim().replace(/[\\/]+$/, '');
  const imagesDir = outDir + '/images';
  const roots = Environment.fileSystemRoots || [];
  if (!roots.some((r) => outDir.toLowerCase().startsWith(String(r).toLowerCase()))) {
    alert('Failed: the output path is not in the allowed list: ' + outDir +
      '\nAllowed folders: ' + (roots.join(', ') || '(none)') + '\n\n' + PERMISSION_HINT);
    return;
  }
  if (!ensureFolder(imagesDir)) {
    console.log('Warning: could not create the images folder automatically. If export fails, create an images folder inside the output path manually.');
  }
  const sampleColor = makeColorSampler(doc);
  const files = [];
  try {
    bands.forEach((band, i) => {
      const name = prefix + '-' + String(i + 1).padStart(2, '0') + '.' + ext;
      exportBand(doc, band.y, band.height, imagesDir + '/' + name, preset);
      files.push({ name, ...band, bgcolor: sampleColor(band.y + band.height) });
      console.log('Exported ' + name + ' (y=' + band.y + ', ' + W + 'x' + band.height + ')');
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
    console.log('Wrote ' + htmlName);

    alert('Done: exported ' + files.length + ' image band(s) to ' + imagesDir +
      ' and ' + htmlName + ' to ' + outDir + '.\n' +
      files.map((f) => f.name + ' (' + W + 'x' + f.height + ')').join('\n') +
      (H % MULTIPLE !== 0 ? '\n\nNote: the document height is not a multiple of 4, so the last band height is not either.' : ''));
  } catch (e) {
    alert('Export stopped: ' + (e && e.message ? e.message : e) +
      '\nBands completed: ' + files.length + '.');
  }
}

main();
