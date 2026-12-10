'use strict';

/**
 * NIRF Report Excel (.xlsx) Builder (ExcelJS)
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Strictly creates 8 native editable worksheets:
 *   1. Intake
 *   2. Student Strength
 *   3. UG Placement
 *   4. PG Placement
 *   5. PhD Details
 *   6. Sponsored Research
 *   7. Consultancy
 *   8. Faculty Details
 *
 * All sheets include CHRIST University logo, institutional branding, metadata,
 * freeze panes, landscape A4 print setup, repeated print titles, numeric cells
 * where numeric (keeping '-' for missing), INR Indian number formatting, and
 * CWE-1236 formula-injection sanitization on string cells.
 */

const ExcelJS = require('exceljs');
const { getLogoBuffer } = require('./logoHelper');
const { sanitizeSpreadsheetCell } = require('./spreadsheetSanitizer');
const { CHRIST_COLORS, buildCanonicalNirfDocumentModel } = require('./nirfLayoutSpec');

const ARGB = {
  blue: `FF${CHRIST_COLORS.blueHex}`,
  gold: `FF${CHRIST_COLORS.goldHex}`,
  charcoal: `FF${CHRIST_COLORS.charcoalHex}`,
  muted: `FF${CHRIST_COLORS.slateMutedHex}`,
  surface: `FF${CHRIST_COLORS.surfaceHex}`,
  tintBlue: `FF${CHRIST_COLORS.tintBlueHex}`,
  tintGold: `FF${CHRIST_COLORS.tintGoldHex}`,
  border: `FF${CHRIST_COLORS.borderHex}`,
  white: 'FFFFFFFF'
};

const CELL_BORDER = {
  top: { style: 'thin', color: { argb: ARGB.border } },
  bottom: { style: 'thin', color: { argb: ARGB.border } },
  left: { style: 'thin', color: { argb: ARGB.border } },
  right: { style: 'thin', color: { argb: ARGB.border } }
};

function colLetter(n) {
  let s = '';
  let num = n;
  while (num > 0) {
    const m = (num - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    num = Math.floor((num - 1) / 26);
  }
  return s;
}

function writeCellVal(cell, rawVal, options = {}) {
  if (rawVal === null || rawVal === undefined || rawVal === '') {
    cell.value = '-';
    cell.alignment = { horizontal: options.align || 'center', vertical: 'middle', wrapText: true };
    return;
  }
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    cell.value = rawVal;
    cell.numFmt = options.isCurrency ? '#,##,##0' : '#,##0';
    cell.alignment = { horizontal: options.align || 'center', vertical: 'middle', wrapText: true };
    return;
  }
  cell.value = sanitizeSpreadsheetCell(String(rawVal));
  cell.alignment = { horizontal: options.align || 'left', vertical: 'middle', wrapText: true };
}

function estimateRowHeight(values, colWidths, baseHeight = 22) {
  let maxLines = 1;
  values.forEach((v, idx) => {
    const txt = v === null || v === undefined ? '-' : String(v);
    const width = Math.max((colWidths[idx] || 16) - 2, 8);
    const lines = txt.split(/\r?\n/).reduce((acc, part) => acc + Math.max(Math.ceil(part.length / width), 1), 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.max(baseHeight, maxLines * 14 + 8);
}

async function buildNirfExcel(snapshot) {
  const model = buildCanonicalNirfDocumentModel(snapshot);
  const { meta } = model;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CHRIST (Deemed to be University) - IQAC Platform';
  wb.lastModifiedBy = 'CHRIST IQAC NIRF Engine';
  wb.created = new Date();
  wb.modified = new Date();

  const logoBuf = getLogoBuffer();
  const logoImageId = logoBuf ? wb.addImage({ buffer: logoBuf, extension: 'png' }) : null;

  function initSheet(sheetName, colWidths, sectionBannerTitle, freezeHeaderRow = 6, extraNotice = null) {
    const numCols = colWidths.length;
    const endCol = colLetter(numCols);
    const ws = wb.addWorksheet(sheetName, {
      pageSetup: {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9, // A4
        margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 }
      },
      views: [{ showGridLines: true, state: 'frozen', ySplit: freezeHeaderRow }]
    });

    colWidths.forEach((w, idx) => {
      ws.getColumn(idx + 1).width = w;
    });

    // Row 1-2 Banner with Logo
    ws.getRow(1).height = 22;
    ws.getRow(2).height = 20;
    ws.mergeCells(`A1:${endCol}1`);
    ws.mergeCells(`A2:${endCol}2`);
    const titleCell = ws.getCell('A1');
    titleCell.value = sanitizeSpreadsheetCell(`${meta.instituteName} [${meta.instituteCode}] — ${meta.frameworkTitle}`);
    titleCell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: ARGB.blue } };
    titleCell.alignment = { horizontal: 'right', vertical: 'middle' };

    const subCell = ws.getCell('A2');
    subCell.value = sanitizeSpreadsheetCell(`${meta.cycleTitle} | Snapshot ${meta.snapshotCode} (v${meta.versionNumber} - ${meta.status})`);
    subCell.font = { name: 'Calibri', size: 9.5, color: { argb: ARGB.muted } };
    subCell.alignment = { horizontal: 'right', vertical: 'middle' };

    if (logoImageId !== null) {
      ws.addImage(logoImageId, {
        tl: { col: 0.1, row: 0.1 },
        ext: { width: 140, height: 46 }
      });
    }

    // Gold accent rule Row 3
    ws.getRow(3).height = 4;
    ws.mergeCells(`A3:${endCol}3`);
    ws.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.gold } };

    // Section Title Row 4
    ws.getRow(4).height = 22;
    ws.mergeCells(`A4:${endCol}4`);
    const secCell = ws.getCell('A4');
    secCell.value = sanitizeSpreadsheetCell(sectionBannerTitle);
    secCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: ARGB.charcoal } };
    secCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.tintBlue } };
    secCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    let nextRow = 5;
    if (extraNotice) {
      ws.getRow(nextRow).height = 18;
      ws.mergeCells(`A${nextRow}:${endCol}${nextRow}`);
      const nCell = ws.getCell(`A${nextRow}`);
      nCell.value = sanitizeSpreadsheetCell(extraNotice);
      nCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: ARGB.blue } };
      nCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.tintGold } };
      nextRow += 1;
    }

    return { ws, nextRow, endCol };
  }

  function writeTableBlock(ws, startRow, headers, rawRows, colWidths, alignments, opts = {}) {
    let rIdx = startRow;
    const hdrRow = ws.getRow(rIdx);
    hdrRow.height = estimateRowHeight(headers, colWidths, 28);
    headers.forEach((h, idx) => {
      const cell = hdrRow.getCell(idx + 1);
      cell.value = sanitizeSpreadsheetCell(h);
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: ARGB.white } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ARGB.blue } };
      cell.alignment = { horizontal: alignments[idx] || 'center', vertical: 'middle', wrapText: true };
      cell.border = CELL_BORDER;
    });
    rIdx += 1;

    rawRows.forEach((rowVals, rowOffset) => {
      const row = ws.getRow(rIdx);
      const dispValsForHeight = rowVals.map((v, idx) => {
        if (opts.currencyRowIndices?.has(rowOffset) && idx > 0 && typeof v === 'number') {
          return v.toLocaleString('en-IN');
        }
        return v;
      });
      row.height = estimateRowHeight(dispValsForHeight, colWidths, 22);
      const rowBg = rowOffset % 2 === 1 ? ARGB.surface : ARGB.white;

      rowVals.forEach((val, idx) => {
        const cell = row.getCell(idx + 1);
        const isFirst = idx === 0;
        const isCurr = opts.currencyCols?.has(idx) || opts.currencyRowIndices?.has(rowOffset);
        writeCellVal(cell, val, {
          align: alignments[idx] || (isFirst ? 'left' : 'center'),
          isCurrency: Boolean(isCurr)
        });
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: isFirst,
          color: { argb: ARGB.charcoal }
        };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.border = CELL_BORDER;
      });
      rIdx += 1;
    });

    return rIdx;
  }

  // Sheet 1: Intake
  {
    const widths = [32, ...model.sec1.headers.slice(1).map(() => 15)];
    const { ws, nextRow } = initSheet('Intake', widths, model.sec1.title, 5);
    writeTableBlock(ws, nextRow, model.sec1.headers, model.sec1.rows, widths, model.sec1.alignments);
    ws.pageSetup.printTitlesRow = '1:5';
  }

  // Sheet 2: Student Strength
  {
    const widths = [24, 13, 13, 13, 15, 15, 15, 16, 17, 19, 19, 19, 19];
    const { ws, nextRow } = initSheet('Student Strength', widths, model.sec2.title, 5);
    writeTableBlock(ws, nextRow, model.sec2.headers, model.sec2.rows, widths, model.sec2.alignments);
    ws.pageSetup.printTitlesRow = '1:5';
  }

  // Sheet 3: UG Placement (includes Section 3 parent heading notice)
  {
    const widths = [14, 15, 15, 14, 16, 14, 16, 13, 32, 16];
    const { ws, nextRow } = initSheet(
      'UG Placement',
      widths,
      model.sec4.title,
      6,
      `${model.sec3.title} — ${model.sec3.note}`
    );
    // Display numeric INR in salary cell + separate display words on sheet if helpful, OR preserve exact salary+words text / numeric INR!
    // Wait: user requested numeric formatting + currency in words cleanly in Excel: pass displayRows or numeric + words!
    // Let's keep median salary INR numeric AND add an adjacent column 'Median Salary in Words (INR)' OR render numeric cell? Wait: let's match exact 10 columns cleanly while preserving numeric INR or formatted words cleanly:
    // Notice prompt: "Native numeric and currency cell formats (not plain unformatted text blobs)" -> numeric cell for INR in Col 9 (`#,##,##0`) + append clean `Median Salary (Words)` column OR keep 10 columns + words note below! Adding a 2-row "Median Salary in Words" summary right below keeps the 10-column table numeric AND editable!
    const afterTable = writeTableBlock(ws, nextRow, model.sec4.headers, model.sec4.rows, widths, model.sec4.alignments, {
      currencyCols: new Set([8])
    });
    const wordRowStart = afterTable + 1;
    ws.getRow(wordRowStart).getCell(1).value = 'Median Salary in Words (INR):';
    ws.getRow(wordRowStart).getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: ARGB.blue } };
    (snapshot.resolvedSections?.ugPlacement?.rows || []).forEach((r, idx) => {
      const rr = ws.getRow(wordRowStart + 1 + idx);
      rr.getCell(1).value = sanitizeSpreadsheetCell(r.graduationAcademicYear);
      rr.getCell(2).value = sanitizeSpreadsheetCell(r.medianSalaryDisplay || '-');
    });
    ws.pageSetup.printTitlesRow = '1:6';
  }

  // Sheet 4: PG Placement
  {
    const widths = [15, 17, 17, 15, 18, 14, 34, 17];
    const { ws, nextRow } = initSheet('PG Placement', widths, model.sec5.title, 6, `${model.sec3.title}`);
    const afterTable = writeTableBlock(ws, nextRow, model.sec5.headers, model.sec5.rows, widths, model.sec5.alignments, {
      currencyCols: new Set([6])
    });
    const wordRowStart = afterTable + 1;
    ws.getRow(wordRowStart).getCell(1).value = 'Median Salary in Words (INR):';
    ws.getRow(wordRowStart).getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: ARGB.blue } };
    (snapshot.resolvedSections?.pgPlacement?.rows || []).forEach((r, idx) => {
      const rr = ws.getRow(wordRowStart + 1 + idx);
      rr.getCell(1).value = sanitizeSpreadsheetCell(r.graduationAcademicYear);
      rr.getCell(2).value = sanitizeSpreadsheetCell(r.medianSalaryDisplay || '-');
    });
    ws.pageSetup.printTitlesRow = '1:6';
  }

  // Sheet 5: PhD Details
  {
    const widths = [32, 18, 18, 18];
    const { ws, nextRow } = initSheet('PhD Details', widths, model.sec6.title, 5);
    const after6A = writeTableBlock(ws, nextRow, model.sec6.partA.headers, model.sec6.partA.rows, [32, 22], model.sec6.partA.alignments);
    ws.mergeCells(`A${after6A + 1}:D${after6A + 1}`);
    const sub6b = ws.getCell(`A${after6A + 1}`);
    sub6b.value = model.sec6.partB.title;
    sub6b.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: ARGB.blue } };
    writeTableBlock(ws, after6A + 2, model.sec6.partB.headers, model.sec6.partB.rows, widths, model.sec6.partB.alignments);
    ws.pageSetup.printTitlesRow = '1:5';
  }

  // Sheet 6: Sponsored Research
  {
    const widths = [38, 32, 32, 32];
    const { ws, nextRow } = initSheet('Sponsored Research', widths, model.sec7.title, 5);
    writeTableBlock(ws, nextRow, model.sec7.headers, model.sec7.rows, widths, model.sec7.alignments, {
      currencyRowIndices: new Set([2])
    });
    ws.pageSetup.printTitlesRow = '1:5';
  }

  // Sheet 7: Consultancy
  {
    const widths = [38, 32, 32, 32];
    const { ws, nextRow } = initSheet('Consultancy', widths, model.sec8.title, 5);
    writeTableBlock(ws, nextRow, model.sec8.headers, model.sec8.rows, widths, model.sec8.alignments, {
      currencyRowIndices: new Set([2])
    });
    ws.pageSetup.printTitlesRow = '1:5';
  }

  // Sheet 8: Faculty Details
  {
    const widths = [44, 24];
    const { ws, nextRow } = initSheet('Faculty Details', widths, model.sec9.title, 5);
    writeTableBlock(ws, nextRow, model.sec9.headers, model.sec9.rows, widths, model.sec9.alignments);
    ws.pageSetup.printTitlesRow = '1:5';
  }

  return wb.xlsx.writeBuffer();
}

module.exports = {
  buildNirfExcel
};
