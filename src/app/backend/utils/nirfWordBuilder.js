'use strict';

/**
 * NIRF Report Microsoft Word (.docx) Builder
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Uses `docx@9.15.3` with:
 * - A4 Landscape pages (16838 x 11906 dxa) matching NIRF wide-table structure
 * - Official CHRIST University logo, CHRIST Blue (#2957A4), Gold (#D2AE6D), Charcoal (#201E1E)
 * - Native editable Word tables with exact DXA widths
 * - Repeated headers (`tableHeader: true`) & no split rows (`cantSplit: true`)
 * - Synchronized `Page X of Y` footer
 */

const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  ShadingType,
  ImageRun,
  PageOrientation,
  Footer,
  Header,
  PageNumber,
  VerticalAlign
} = require('docx');
const { getLogoBuffer, getLogoInfo } = require('./logoHelper');
const { CHRIST_COLORS, buildCanonicalNirfDocumentModel } = require('./nirfLayoutSpec');

// A4 Landscape dimensions in twips (dxa): 297mm x 210mm
const PAGE_WIDTH_DXA = 16838;
const PAGE_HEIGHT_DXA = 11906;
const MARGIN_DXA = 567; // ~10mm margins
const USABLE_WIDTH_DXA = PAGE_WIDTH_DXA - MARGIN_DXA * 2; // 15704 dxa

const THIN_BORDER = { style: BorderStyle.SINGLE, size: 4, color: CHRIST_COLORS.borderHex };
const TABLE_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
  insideHorizontal: THIN_BORDER,
  insideVertical: THIN_BORDER
};
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'auto' };
const BORDERLESS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER
};

function toDocxAlign(alignStr) {
  if (alignStr === 'center') return AlignmentType.CENTER;
  if (alignStr === 'right') return AlignmentType.RIGHT;
  return AlignmentType.LEFT;
}

function makeSectionTitle(titleText, subtitle = null) {
  const paras = [
    new Paragraph({
      spacing: { before: 220, after: subtitle ? 40 : 100 },
      keepNext: true,
      border: {
        left: { style: BorderStyle.SINGLE, size: 18, color: CHRIST_COLORS.goldHex, space: 6 }
      },
      children: [
        new TextRun({
          text: titleText,
          bold: true,
          size: 22, // 11pt
          color: CHRIST_COLORS.blueHex,
          font: 'Calibri'
        })
      ]
    })
  ];
  if (subtitle) {
    paras.push(
      new Paragraph({
        spacing: { before: 0, after: 80 },
        keepNext: true,
        children: [
          new TextRun({
            text: subtitle,
            bold: true,
            size: 18, // 9pt
            color: CHRIST_COLORS.slateMutedHex,
            font: 'Calibri'
          })
        ]
      })
    );
  }
  return paras;
}

function buildNativeNirfTable(spec, fontSizeHalfPt = 16) {
  const ratioSum = spec.colRatios.reduce((a, b) => a + b, 0);
  const colWidths = spec.colRatios.map((r) => Math.floor((r / ratioSum) * USABLE_WIDTH_DXA));
  // Adjust last column for rounding precision so total equals exact USABLE_WIDTH_DXA
  const sumSoFar = colWidths.slice(0, -1).reduce((a, b) => a + b, 0);
  colWidths[colWidths.length - 1] = USABLE_WIDTH_DXA - sumSoFar;

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: spec.headers.map((h, idx) =>
      new TableCell({
        width: { size: colWidths[idx], type: WidthType.DXA },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: CHRIST_COLORS.blueHex },
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 80, bottom: 80, left: 70, right: 70 },
        children: [
          new Paragraph({
            alignment: toDocxAlign(spec.alignments[idx] || 'center'),
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text: String(h),
                bold: true,
                size: Math.max(fontSizeHalfPt - 1, 14),
                color: CHRIST_COLORS.whiteHex,
                font: 'Calibri'
              })
            ]
          })
        ]
      })
    )
  });

  const bodyRows = spec.displayRows.map((rowVals, rowIdx) => {
    const fillHex = rowIdx % 2 === 1 ? CHRIST_COLORS.surfaceHex : CHRIST_COLORS.whiteHex;
    return new TableRow({
      cantSplit: true,
      children: rowVals.map((val, colIdx) =>
        new TableCell({
          width: { size: colWidths[colIdx], type: WidthType.DXA },
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: fillHex },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 75, bottom: 75, left: 70, right: 70 },
          children: [
            new Paragraph({
              alignment: toDocxAlign(spec.alignments[colIdx] || (colIdx === 0 ? 'left' : 'center')),
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: String(val),
                  bold: colIdx === 0,
                  size: fontSizeHalfPt,
                  color: CHRIST_COLORS.charcoalHex,
                  font: 'Calibri'
                })
              ]
            })
          ]
        })
      )
    });
  });

  return new Table({
    width: { size: USABLE_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: colWidths,
    borders: TABLE_BORDERS,
    rows: [headerRow, ...bodyRows]
  });
}

async function buildNirfWord(snapshot) {
  const model = buildCanonicalNirfDocumentModel(snapshot);
  const { meta } = model;
  const logoBuf = getLogoBuffer();
  const logoInfo = getLogoInfo();

  const hasLogo = Boolean(logoBuf && logoInfo);
  const headerCells = [];
  if (hasLogo) {
    const hPx = 42;
    const wPx = Math.round(hPx * (logoInfo.aspectRatio || 2.95));
    headerCells.push(
      new TableCell({
        width: { size: 3200, type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        children: [
          new Paragraph({
            children: [
              new ImageRun({
                data: logoBuf,
                type: 'png',
                transformation: { width: wPx, height: hPx }
              })
            ]
          })
        ]
      })
    );
  }
  headerCells.push(
    new TableCell({
      width: { size: USABLE_WIDTH_DXA - (hasLogo ? 3200 : 0), type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 0, after: 20 },
          children: [
            new TextRun({
              text: `${meta.frameworkTitle} — ${meta.ministryLine}`,
              bold: true,
              size: 20,
              color: CHRIST_COLORS.blueHex,
              font: 'Calibri'
            })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 0, after: 0 },
          children: [
            new TextRun({
              text: `${meta.cycleTitle}  |  ${meta.instituteName} [${meta.instituteCode}]`,
              size: 17,
              color: CHRIST_COLORS.slateMutedHex,
              font: 'Calibri'
            })
          ]
        })
      ]
    })
  );

  const children = [];

  // Institutional Title & Metadata Banner Table
  children.push(
    new Table({
      width: { size: USABLE_WIDTH_DXA, type: WidthType.DXA },
      borders: BORDERLESS,
      rows: [new TableRow({ children: headerCells })]
    })
  );

  children.push(
    new Paragraph({
      spacing: { before: 100, after: 140 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: CHRIST_COLORS.surfaceHex },
      border: {
        top: { style: BorderStyle.SINGLE, size: 12, color: CHRIST_COLORS.goldHex },
        bottom: THIN_BORDER,
        left: THIN_BORDER,
        right: THIN_BORDER
      },
      children: [
        new TextRun({
          text: `  Snapshot: ${meta.snapshotCode}   |   Version: v${meta.versionNumber}   |   Status: ${meta.status}   |   Base AY: ${meta.baseAcademicYear}   |   Rules: ${meta.ruleVersion}   |   Generated: ${meta.generatedAtIst}`,
          size: 16,
          color: CHRIST_COLORS.charcoalHex,
          font: 'Calibri'
        })
      ]
    })
  );

  // Section 1
  children.push(...makeSectionTitle(model.sec1.title));
  children.push(buildNativeNirfTable(model.sec1, 17));

  // Section 2 (13 columns)
  children.push(...makeSectionTitle(model.sec2.title));
  children.push(buildNativeNirfTable(model.sec2, 15));

  // Section 3 (Parent Heading Only)
  children.push(
    new Paragraph({
      spacing: { before: 240, after: 80 },
      keepNext: true,
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: CHRIST_COLORS.tintBlueHex },
      border: { left: { style: BorderStyle.SINGLE, size: 20, color: CHRIST_COLORS.blueHex, space: 8 } },
      children: [
        new TextRun({
          text: `  ${model.sec3.title}`,
          bold: true,
          size: 22,
          color: CHRIST_COLORS.blueHex,
          font: 'Calibri'
        })
      ]
    })
  );

  // Section 4
  children.push(...makeSectionTitle(model.sec4.title));
  children.push(buildNativeNirfTable(model.sec4, 15));

  // Section 5
  children.push(...makeSectionTitle(model.sec5.title));
  children.push(buildNativeNirfTable(model.sec5, 16));

  // Section 6
  children.push(...makeSectionTitle(model.sec6.title, model.sec6.partA.title));
  children.push(buildNativeNirfTable(model.sec6.partA, 17));
  children.push(...makeSectionTitle(model.sec6.partB.title));
  children.push(buildNativeNirfTable(model.sec6.partB, 17));

  // Section 7
  children.push(...makeSectionTitle(model.sec7.title));
  children.push(buildNativeNirfTable(model.sec7, 17));

  // Section 8
  children.push(...makeSectionTitle(model.sec8.title));
  children.push(buildNativeNirfTable(model.sec8, 17));

  // Section 9
  children.push(...makeSectionTitle(model.sec9.title));
  children.push(buildNativeNirfTable(model.sec9, 17));

  // Validation & Override Disclosure
  children.push(
    new Paragraph({
      spacing: { before: 220, after: 40 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: CHRIST_COLORS.tintGoldHex },
      border: {
        top: { style: BorderStyle.SINGLE, size: 8, color: CHRIST_COLORS.goldHex },
        bottom: THIN_BORDER,
        left: THIN_BORDER,
        right: THIN_BORDER
      },
      children: [
        new TextRun({
          text: `  Governance Notice: Missing/unrecorded IQAC fields appear as '-' (never fabricated or defaulted to 0). Validation: ${meta.validationSummary?.summary?.completeSections ?? 0}/9 complete sections, ${meta.validationSummary?.summary?.warningCount ?? 0} warning(s), ${meta.validationSummary?.summary?.blockingErrorCount ?? 0} blocking error(s), ${meta.overridesCount} audited override(s). Checksum: ${meta.checksum}`,
          size: 15,
          color: CHRIST_COLORS.charcoalHex,
          font: 'Calibri'
        })
      ]
    })
  );

  const doc = new Document({
    creator: 'CHRIST (Deemed to be University) - IQAC Platform',
    title: `NIRF Report ${snapshot.reportingYear} - ${meta.snapshotCode}`,
    sections: [
      {
        properties: {
          page: {
            size: {
              width: PAGE_WIDTH_DXA,
              height: PAGE_HEIGHT_DXA,
              orientation: PageOrientation.LANDSCAPE
            },
            margin: {
              top: MARGIN_DXA,
              bottom: MARGIN_DXA,
              left: MARGIN_DXA,
              right: MARGIN_DXA
            }
          }
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${meta.instituteName} (${meta.instituteCode})  |  India Rankings '${snapshot.reportingYear}'  |  ${meta.snapshotCode}`,
                    size: 14,
                    color: CHRIST_COLORS.slateMutedHex,
                    font: 'Calibri'
                  })
                ]
              })
            ]
          })
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${meta.instituteName} IQAC  |  Page `,
                    size: 15,
                    color: CHRIST_COLORS.slateMutedHex,
                    font: 'Calibri'
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    bold: true,
                    size: 15,
                    color: CHRIST_COLORS.blueHex,
                    font: 'Calibri'
                  }),
                  new TextRun({
                    text: ' of ',
                    size: 15,
                    color: CHRIST_COLORS.slateMutedHex,
                    font: 'Calibri'
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    bold: true,
                    size: 15,
                    color: CHRIST_COLORS.blueHex,
                    font: 'Calibri'
                  })
                ]
              })
            ]
          })
        },
        children
      }
    ]
  });

  return Packer.toBuffer(doc);
}

module.exports = {
  buildNirfWord
};
