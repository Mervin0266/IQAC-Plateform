'use strict';

/**
 * NIRF Report PDF Builder (Pure Node.js PDF 1.4 Engine)
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Design & Layout Guarantees:
 * - Default A4 Landscape orientation (841.89 x 595.28 pt) across all NIRF pages
 * - Official CHRIST logo embedded from src/assets/logo.png + CHRIST Blue (#2957A4),
 *   Gold (#D2AE6D), and Charcoal (#201E1E) visual hierarchy
 * - Exact multiline column headers & wrapped text without overlap or clipping
 * - Automatic repeated table column headers whenever a table spans pages
 * - Exact '-' vs '0' semantic parity with interactive UI preview, XLSX, and DOCX
 * - Post-computed dynamic pagination ("Page X of Y")
 */

const { getLogoPdfImageStreams } = require('./logoHelper');
const { CHRIST_COLORS, buildCanonicalNirfDocumentModel } = require('./nirfLayoutSpec');

function escapePdfText(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/₹/g, 'Rs. ')
    .replace(/–/g, '-')
    .replace(/—/g, '--')
    .replace(/•/g, '*')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function estimateTextWidth(text, fontSize, isBold = false) {
  const s = String(text || '');
  // Conservative Helvetica width multiplier so wrapped text never spills past cell borders
  const factor = isBold ? 0.56 : 0.52;
  return s.length * fontSize * factor;
}

function wrapCellText(text, maxWidthPt, fontSize, isBold = false) {
  const raw = String(text === null || text === undefined ? '-' : text).trim();
  if (!raw) return ['-'];

  const paragraphs = raw.split(/\r?\n/);
  const lines = [];
  const usable = Math.max(maxWidthPt, 14);

  paragraphs.forEach((para) => {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      return;
    }
    let current = '';
    words.forEach((w) => {
      const candidate = current ? `${current} ${w}` : w;
      if (estimateTextWidth(candidate, fontSize, isBold) <= usable) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break oversized single tokens cleanly if narrower than column
        if (estimateTextWidth(w, fontSize, isBold) > usable) {
          const maxChars = Math.max(Math.floor(usable / (fontSize * (isBold ? 0.58 : 0.54))), 3);
          let idx = 0;
          while (idx < w.length) {
            const slice = w.slice(idx, idx + maxChars);
            if (idx + maxChars < w.length) {
              lines.push(slice);
            } else {
              current = slice;
            }
            idx += maxChars;
          }
        } else {
          current = w;
        }
      }
    });
    if (current) lines.push(current);
  });

  return lines.length > 0 ? lines : ['-'];
}

function buildNirfPdf(snapshot) {
  const model = buildCanonicalNirfDocumentModel(snapshot);
  const { meta } = model;
  const logoStreams = getLogoPdfImageStreams();

  const pageWidth = 841.89;   // A4 Landscape width (pt)
  const pageHeight = 595.28;  // A4 Landscape height (pt)
  const marginX = 28;
  const marginTop = 24;
  const marginBottom = 28;
  const contentWidth = pageWidth - marginX * 2; // 785.89 pt

  const pages = [];
  let ops = [];
  let currentY = pageHeight - marginTop;

  function rgbFill(c) {
    return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} rg`;
  }
  function rgbStroke(c) {
    return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} RG`;
  }

  function drawRect(x, yTop, w, h, fillRgb = null, strokeRgb = null, lineWidth = 0.5) {
    const yBottom = yTop - h;
    if (fillRgb) {
      ops.push(`${rgbFill(fillRgb)} ${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    }
    if (strokeRgb) {
      ops.push(`${lineWidth.toFixed(2)} w ${rgbStroke(strokeRgb)} ${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    }
  }

  function drawText(text, x, yBaseline, fontSize, fontKey = 'F1', colorRgb = CHRIST_COLORS.charcoalPdf) {
    ops.push(`BT /${fontKey} ${fontSize} Tf ${rgbFill(colorRgb)} ${x.toFixed(2)} ${yBaseline.toFixed(2)} Td (${escapePdfText(text)}) Tj ET`);
  }

  function drawAlignedText(text, cellX, cellW, padX, yBaseline, fontSize, fontKey, colorRgb, align = 'left') {
    const w = estimateTextWidth(text, fontSize, fontKey === 'F2');
    let tx = cellX + padX;
    if (align === 'center') {
      tx = cellX + Math.max(padX, (cellW - w) / 2);
    } else if (align === 'right') {
      tx = cellX + Math.max(padX, cellW - padX - w);
    }
    drawText(text, tx, yBaseline, fontSize, fontKey, colorRgb);
  }

  function drawRunningHeader(isContinuation = false) {
    // Top CHRIST Blue & Gold double accent bar
    drawRect(0, pageHeight, pageWidth, 4, CHRIST_COLORS.bluePdf);
    drawRect(0, pageHeight - 4, pageWidth, 2, CHRIST_COLORS.goldPdf);

    if (isContinuation) {
      drawText(
        `${meta.instituteName} (${meta.instituteCode})  |  India Rankings '${meta.cycleTitle.match(/'(\d{4})'/)?.[1] || ''}' (Continued)`,
        marginX,
        pageHeight - 20,
        8.5,
        'F2',
        CHRIST_COLORS.bluePdf
      );
      drawAlignedText(
        `Snapshot: ${meta.snapshotCode} (v${meta.versionNumber} - ${meta.status})`,
        marginX,
        contentWidth,
        0,
        pageHeight - 20,
        8,
        'F1',
        CHRIST_COLORS.mutedPdf,
        'right'
      );
      ops.push(`0.6 w ${rgbStroke(CHRIST_COLORS.borderPdf)} ${marginX} ${(pageHeight - 25).toFixed(2)} m ${(pageWidth - marginX).toFixed(2)} ${(pageHeight - 25).toFixed(2)} l S`);
      currentY = pageHeight - 34;
    } else {
      // Page 1 full institutional banner
      let textStartX = marginX;
      if (logoStreams && logoStreams.width && logoStreams.height) {
        const logoH = 34;
        const logoW = logoH * (logoStreams.width / logoStreams.height);
        const logoBottomY = pageHeight - 46;
        ops.push(`q ${logoW.toFixed(2)} 0 0 ${logoH.toFixed(2)} ${marginX.toFixed(2)} ${logoBottomY.toFixed(2)} cm /ImLogo Do Q`);
        textStartX = marginX + logoW + 12;
      }

      drawText(meta.frameworkTitle.toUpperCase(), textStartX, pageHeight - 23, 12, 'F2', CHRIST_COLORS.bluePdf);
      drawText(`${meta.ministryLine}  |  ${meta.cycleTitle}`, textStartX, pageHeight - 36, 9, 'F1', CHRIST_COLORS.charcoalPdf);
      drawText(`Institute Name: ${meta.instituteName} [${meta.instituteCode}]`, textStartX, pageHeight - 48, 8.5, 'F2', CHRIST_COLORS.mutedPdf);

      // Metadata strip
      const stripY = pageHeight - 56;
      const stripH = 22;
      drawRect(marginX, stripY, contentWidth, stripH, CHRIST_COLORS.surfacePdf, CHRIST_COLORS.borderPdf, 0.6);
      drawText(`Scope: Institution-wide (Base AY ${meta.baseAcademicYear})`, marginX + 8, stripY - 14, 8, 'F1', CHRIST_COLORS.charcoalPdf);
      drawText(`Snapshot: ${meta.snapshotCode}  |  Version: v${meta.versionNumber}  |  Workflow Status: ${meta.status}`, marginX + 255, stripY - 14, 8, 'F2', CHRIST_COLORS.bluePdf);
      drawAlignedText(
        `Rules: ${meta.ruleVersion}  |  Generated: ${meta.generatedAtIst}`,
        marginX,
        contentWidth - 8,
        0,
        stripY - 14,
        7.5,
        'F1',
        CHRIST_COLORS.mutedPdf,
        'right'
      );

      currentY = stripY - stripH - 12;
    }
  }

  function startNewPage(isContinuation = true) {
    if (ops.length > 0) {
      pages.push(ops.join('\n'));
    }
    ops = [];
    drawRunningHeader(isContinuation);
  }

  function ensureSpace(neededHeight, repeatHeaderFn = null) {
    if (currentY - neededHeight < marginBottom + 12) {
      startNewPage(true);
      if (repeatHeaderFn) repeatHeaderFn();
    }
  }

  function drawSectionHeading(titleText, subtitleText = null, keepWithTableHeight = 52) {
    ensureSpace(keepWithTableHeight);
    drawRect(marginX, currentY, 3, 14, CHRIST_COLORS.goldPdf);
    drawText(titleText, marginX + 8, currentY - 10.5, 10, 'F2', CHRIST_COLORS.bluePdf);
    currentY -= 16;
    if (subtitleText) {
      const subLines = wrapCellText(subtitleText, contentWidth - 10, 8, false);
      subLines.forEach((line) => {
        drawText(line, marginX + 8, currentY - 8, 8, 'F1', CHRIST_COLORS.mutedPdf);
        currentY -= 11;
      });
    }
    currentY -= 4;
  }

  function drawTable(spec, opts = {}) {
    const fontSize = opts.fontSize || 7.4;
    const headerFontSize = opts.headerFontSize || 7.2;
    const padX = opts.padX || 4;
    const padY = opts.padY || 4;
    const lineHeight = fontSize + 2.4;
    const hdrLineHeight = headerFontSize + 2.4;

    const ratioSum = spec.colRatios.reduce((a, b) => a + b, 0);
    const colWidths = spec.colRatios.map((r) => (r / ratioSum) * contentWidth);

    const headerWrapped = spec.headers.map((h, idx) =>
      wrapCellText(h, colWidths[idx] - padX * 2, headerFontSize, true)
    );
    const maxHdrLines = Math.max(...headerWrapped.map((l) => l.length), 1);
    const headerHeight = maxHdrLines * hdrLineHeight + padY * 2;

    // Precompute row heights so small NIRF tables + their heading stay intact together
    const computedRows = spec.displayRows.map((row) => {
      const cellWrapped = row.map((cell, idx) =>
        wrapCellText(cell, colWidths[idx] - padX * 2, fontSize, idx === 0)
      );
      const maxCellLines = Math.max(...cellWrapped.map((l) => l.length), 1);
      const rowHeight = Math.max(maxCellLines * lineHeight + padY * 2, 18);
      return { row, cellWrapped, rowHeight };
    });

    const headingOverhead = (opts.sectionTitle ? 20 : 0) + (opts.subtitle ? 12 : 0) + (opts.parentBannerTitle ? 26 : 0);
    const totalBodyHeight = computedRows.reduce((s, r) => s + r.rowHeight, 0);
    const totalBlockHeight = headingOverhead + headerHeight + totalBodyHeight;
    const maxSinglePageHeight = pageHeight - marginTop - marginBottom - 60;

    if (totalBlockHeight <= maxSinglePageHeight && currentY - totalBlockHeight < marginBottom + 12) {
      startNewPage(true);
    } else if (currentY - (headingOverhead + headerHeight + 24) < marginBottom + 12) {
      startNewPage(true);
    }

    if (opts.parentBannerTitle) {
      drawRect(marginX, currentY, contentWidth, 20, CHRIST_COLORS.tintBluePdf, CHRIST_COLORS.borderPdf, 0.5);
      drawRect(marginX, currentY, 4, 20, CHRIST_COLORS.bluePdf);
      drawText(opts.parentBannerTitle, marginX + 10, currentY - 13, 10, 'F2', CHRIST_COLORS.bluePdf);
      currentY -= 26;
    }

    if (opts.sectionTitle) {
      drawSectionHeading(opts.sectionTitle, opts.subtitle || null, headerHeight + 24);
    }

    function renderHeaderRow() {
      let cx = marginX;
      drawRect(marginX, currentY, contentWidth, headerHeight, CHRIST_COLORS.bluePdf, CHRIST_COLORS.bluePdf, 0.5);
      spec.headers.forEach((_, colIdx) => {
        const cw = colWidths[colIdx];
        if (colIdx > 0) {
          ops.push(`0.4 w ${rgbStroke([0.35, 0.50, 0.78])} ${cx.toFixed(2)} ${currentY.toFixed(2)} m ${cx.toFixed(2)} ${(currentY - headerHeight).toFixed(2)} l S`);
        }
        const lines = headerWrapped[colIdx];
        const totalTxtH = lines.length * hdrLineHeight;
        let ly = currentY - (headerHeight - totalTxtH) / 2 - headerFontSize + 1.5;
        lines.forEach((ln) => {
          drawAlignedText(ln, cx, cw, padX, ly, headerFontSize, 'F2', CHRIST_COLORS.whitePdf, spec.alignments[colIdx] || 'center');
          ly -= hdrLineHeight;
        });
        cx += cw;
      });
      currentY -= headerHeight;
    }

    renderHeaderRow();

    computedRows.forEach(({ row, cellWrapped, rowHeight }, rowIdx) => {

      if (currentY - rowHeight < marginBottom + 12) {
        startNewPage(true);
        drawText(`${spec.title} (Continued)`, marginX, currentY - 9, 8.5, 'F2', CHRIST_COLORS.mutedPdf);
        currentY -= 14;
        renderHeaderRow();
      }

      const bgColor = rowIdx % 2 === 1 ? CHRIST_COLORS.surfacePdf : CHRIST_COLORS.whitePdf;
      drawRect(marginX, currentY, contentWidth, rowHeight, bgColor, CHRIST_COLORS.borderPdf, 0.5);

      let cx = marginX;
      row.forEach((_, colIdx) => {
        const cw = colWidths[colIdx];
        if (colIdx > 0) {
          ops.push(`0.4 w ${rgbStroke(CHRIST_COLORS.borderPdf)} ${cx.toFixed(2)} ${currentY.toFixed(2)} m ${cx.toFixed(2)} ${(currentY - rowHeight).toFixed(2)} l S`);
        }
        const lines = cellWrapped[colIdx];
        const totalTxtH = lines.length * lineHeight;
        let ly = currentY - (rowHeight - totalTxtH) / 2 - fontSize + 1.5;
        const isFirstCol = colIdx === 0;
        const align = spec.alignments[colIdx] || 'center';
        lines.forEach((ln) => {
          drawAlignedText(
            ln,
            cx,
            cw,
            padX,
            ly,
            fontSize,
            isFirstCol ? 'F2' : 'F1',
            CHRIST_COLORS.charcoalPdf,
            align
          );
          ly -= lineHeight;
        });
        cx += cw;
      });

      currentY -= rowHeight;
    });

    currentY -= 12;
  }

  // Render Page 1 header & all 9 sections dynamically
  startNewPage(false);

  // Section 1: Sanctioned (Approved) Intake
  drawTable(model.sec1, { sectionTitle: model.sec1.title, fontSize: 8, headerFontSize: 7.8 });

  // Section 2: Total Actual Student Strength (13 columns)
  drawTable(model.sec2, { sectionTitle: model.sec2.title, fontSize: 7.2, headerFontSize: 6.7, padX: 3, padY: 4 });

  // Section 3 (Parent Heading) + Section 4: UG [4 Years]
  drawTable(model.sec4, { parentBannerTitle: model.sec3.title, sectionTitle: model.sec4.title, fontSize: 7.2, headerFontSize: 6.8, padX: 3, padY: 4 });

  // Section 5: PG [2 Years]
  drawTable(model.sec5, { sectionTitle: model.sec5.title, fontSize: 7.4, headerFontSize: 7.0, padX: 3.5, padY: 4 });

  // Section 6: Ph.D Student Details (6A + 6B)
  drawTable(model.sec6.partA, { sectionTitle: model.sec6.title, subtitle: model.sec6.partA.title, fontSize: 8, headerFontSize: 7.8 });
  drawTable(model.sec6.partB, { sectionTitle: model.sec6.partB.title, fontSize: 8, headerFontSize: 7.8 });

  // Section 7: Sponsored Research Details
  drawTable(model.sec7, { sectionTitle: model.sec7.title, fontSize: 7.6, headerFontSize: 7.8, padX: 5, padY: 5 });

  // Section 8: Consultancy Project Details
  drawTable(model.sec8, { sectionTitle: model.sec8.title, fontSize: 7.6, headerFontSize: 7.8, padX: 5, padY: 5 });

  // Section 9: Faculty Details
  drawTable(model.sec9, { sectionTitle: model.sec9.title, fontSize: 8.2, headerFontSize: 8, padX: 6, padY: 5 });

  // Snapshot Provenance & Disclosure Block
  ensureSpace(64);
  drawRect(marginX, currentY, contentWidth, 46, CHRIST_COLORS.tintGoldPdf, CHRIST_COLORS.goldPdf, 0.6);
  drawText('DATA GOVERNANCE, VALIDATION & OVERRIDE DISCLOSURE', marginX + 8, currentY - 13, 8.5, 'F2', CHRIST_COLORS.charcoalPdf);
  drawText(
    `Missing/unrecorded IQAC fields are shown strictly as '-' (never fabricated or coerced to 0). Checksum: ${meta.checksum.slice(0, 24)}...`,
    marginX + 8,
    currentY - 26,
    7.8,
    'F1',
    CHRIST_COLORS.charcoalPdf
  );
  drawText(
    `Validation: ${meta.validationSummary?.summary?.completeSections ?? 0}/9 complete sections | Warnings: ${meta.validationSummary?.summary?.warningCount ?? 0} | Blocking errors: ${meta.validationSummary?.summary?.blockingErrorCount ?? 0} | Applied overrides: ${meta.overridesCount}`,
    marginX + 8,
    currentY - 38,
    7.8,
    'F1',
    CHRIST_COLORS.mutedPdf
  );

  if (ops.length > 0) {
    pages.push(ops.join('\n'));
  }

  // Stamp footers on every page with final Page X of Y
  const totalPages = pages.length;
  const stampedPages = pages.map((pageOps, idx) => {
    const footerLine = `0.5 w ${rgbStroke(CHRIST_COLORS.borderPdf)} ${marginX} ${(marginBottom - 4).toFixed(2)} m ${(pageWidth - marginX).toFixed(2)} ${(marginBottom - 4).toFixed(2)} l S`;
    const leftFooter = `BT /F1 7.5 Tf ${rgbFill(CHRIST_COLORS.mutedPdf)} ${marginX} ${(marginBottom - 15).toFixed(2)} Td (${escapePdfText(`${meta.instituteName} | IQAC NIRF Engine | Snapshot ${meta.snapshotCode}`)}) Tj ET`;
    const rightFooter = `BT /F2 7.5 Tf ${rgbFill(CHRIST_COLORS.bluePdf)} ${(pageWidth - marginX - 58).toFixed(2)} ${(marginBottom - 15).toFixed(2)} Td (Page ${idx + 1} of ${totalPages}) Tj ET`;
    return `${pageOps}\n${footerLine}\n${leftFooter}\n${rightFooter}`;
  });

  // Assemble clean PDF 1.4 binary
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  let logoRefStr = '';
  let logoImgObjId = null;
  let logoAlphaObjId = null;
  if (logoStreams && logoStreams.deflatedRgb && logoStreams.deflatedAlpha) {
    logoAlphaObjId = addObj({
      dict: `<< /Type /XObject /Subtype /Image /Width ${logoStreams.width} /Height ${logoStreams.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${logoStreams.deflatedAlpha.length} >>`,
      stream: logoStreams.deflatedAlpha
    });
    logoImgObjId = addObj({
      dict: `<< /Type /XObject /Subtype /Image /Width ${logoStreams.width} /Height ${logoStreams.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ${logoAlphaObjId} 0 R /Filter /FlateDecode /Length ${logoStreams.deflatedRgb.length} >>`,
      stream: logoStreams.deflatedRgb
    });
    logoRefStr = `/XObject << /ImLogo ${logoImgObjId} 0 R >>`;
  }

  const pageObjIds = [];
  const pagesObjPlaceholderIdx = objects.length; // reserve index
  objects.push(null);
  const pagesObjId = pagesObjPlaceholderIdx + 1;

  stampedPages.forEach((streamText) => {
    const streamBuf = Buffer.from(streamText, 'latin1');
    const contentId = addObj({
      dict: `<< /Length ${streamBuf.length} >>`,
      stream: streamBuf
    });
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >> ${logoRefStr} >> /Contents ${contentId} 0 R >>`
    );
    pageObjIds.push(pageId);
  });

  objects[pagesObjPlaceholderIdx] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjId} 0 R >>`);

  const chunks = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'binary')];
  const offsets = [0];
  let byteOffset = chunks[0].length;

  objects.forEach((obj, idx) => {
    offsets.push(byteOffset);
    const id = idx + 1;
    if (typeof obj === 'string') {
      const b = Buffer.from(`${id} 0 obj\n${obj}\nendobj\n`, 'latin1');
      chunks.push(b);
      byteOffset += b.length;
    } else {
      const head = Buffer.from(`${id} 0 obj\n${obj.dict}\nstream\n`, 'latin1');
      const tail = Buffer.from(`\nendstream\nendobj\n`, 'latin1');
      chunks.push(head, obj.stream, tail);
      byteOffset += head.length + obj.stream.length + tail.length;
    }
  });

  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'latin1'));

  return Buffer.concat(chunks);
}

module.exports = {
  buildNirfPdf
};
