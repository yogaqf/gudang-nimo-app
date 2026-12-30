import { formatDateTimeShort } from "@/lib/format";
import {
  formatReportCellValue,
  formatReportFooterCell,
  pdfSafeText,
  reportFileName,
} from "./format";
import type {
  ReportCellValue,
  ReportColumn,
  ReportKpi,
  ReportResult,
  ReportTable,
  ReportTone,
} from "./types";

// ---------------------------------------------------------------------------
// Export XLSX (SheetJS)
// ---------------------------------------------------------------------------

type XlsxModule = typeof import("xlsx");
type XlsxValue = string | number | null;

function exportCellValue(
  column: ReportColumn,
  value: ReportCellValue | undefined,
): XlsxValue {
  if (value === null || value === undefined || value === "") return "";
  if (column.format === "date" && typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : formatReportCellValue(column, value);
  }
  if (column.format === "datetime" && typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : formatReportCellValue(column, value);
  }
  if (
    (column.format === "idr" || column.format === "number") &&
    typeof value === "string"
  ) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : value;
  }
  return value;
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[*?:/\\[\]]/g, " ").replace(/\s+/g, " ").trim();
  return (cleaned || "Laporan").slice(0, 31);
}

function buildWorksheet(
  XLSX: XlsxModule,
  title: string,
  table: ReportTable,
  result: ReportResult,
) {
  const aoa: XlsxValue[][] = [];
  aoa.push([title]);
  aoa.push(["Periode", result.periodLabel]);
  aoa.push(["Filter", result.filterSummary.join(" | ")]);
  aoa.push(["Dibuat", formatDateTimeShort(new Date(result.generatedAt))]);

  if (result.kpis.length > 0) {
    aoa.push([]);
    aoa.push(["Ringkasan"]);
    for (const kpi of result.kpis) {
      aoa.push([kpi.label, kpi.value, kpi.hint ?? ""]);
    }
  }

  aoa.push([]);
  const headerRow = aoa.length;
  aoa.push(table.columns.map((column) => column.label));

  for (const row of table.rows) {
    aoa.push(
      table.columns.map((column) =>
        exportCellValue(column, row[column.key] ?? null),
      ),
    );
  }

  if (table.footer) {
    aoa.push(
      table.columns.map((column, index) =>
        index === 0
          ? (table.footerLabel ?? "TOTAL")
          : exportCellValue(column, table.footer?.[column.key] ?? null),
      ),
    );
  }

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  worksheet["!cols"] = table.columns.map((column, columnIndex) => {
    let maxLength = column.label.length + 2;
    for (let rowIndex = headerRow; rowIndex < aoa.length; rowIndex += 1) {
      const value = aoa[rowIndex]?.[columnIndex];
      if (value !== undefined && value !== null) {
        maxLength = Math.max(maxLength, String(value).length + 2);
      }
    }
    return { wch: Math.min(46, Math.max(10, maxLength)) };
  });

  // Format angka & rupiah pada sel data/total (mulai setelah baris header).
  for (let rowIndex = headerRow + 1; rowIndex < aoa.length; rowIndex += 1) {
    for (
      let columnIndex = 0;
      columnIndex < table.columns.length;
      columnIndex += 1
    ) {
      const column = table.columns[columnIndex];
      if (column.format !== "idr" && column.format !== "number") continue;
      const address = XLSX.utils.encode_cell({
        r: rowIndex,
        c: columnIndex,
      });
      const cell = worksheet[address] as { t?: string; z?: string } | undefined;
      if (cell && cell.t === "n") {
        cell.z = column.format === "idr" ? '"Rp"#,##0' : "#,##0";
      }
    }
  }

  return worksheet;
}

/** Buat dan unduh laporan sebagai workbook Excel (.xlsx). */
export async function exportReportToXlsx(result: ReportResult): Promise<void> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    buildWorksheet(XLSX, result.title, result.table, result),
    sanitizeSheetName(result.title),
  );

  if (result.secondary) {
    XLSX.utils.book_append_sheet(
      workbook,
      buildWorksheet(
        XLSX,
        `${result.title} — ${result.secondary.title}`,
        result.secondary.table,
        result,
      ),
      sanitizeSheetName(result.secondary.title),
    );
  }

  XLSX.writeFile(workbook, reportFileName(result, "xlsx"), {
    compression: true,
  });
}

// ---------------------------------------------------------------------------
// Export PDF (jsPDF + jsPDF-AutoTable)
// ---------------------------------------------------------------------------

const PAGE_MARGIN_X = 24;
const PAGE_MARGIN_BOTTOM = 40;

const TONE_RGB: Record<ReportTone, [number, number, number]> = {
  default: [15, 23, 42],
  emerald: [5, 150, 105],
  amber: [217, 119, 6],
  red: [220, 38, 38],
  violet: [124, 58, 237],
  sky: [2, 132, 199],
};

interface SecondaryBlock {
  title: string;
  description?: string;
  table: ReportTable;
}

function drawKpiRow(
  doc: import("jspdf").jsPDF,
  kpis: ReportKpi[],
  startY: number,
  contentWidth: number,
): number {
  if (kpis.length === 0) return startY;

  const gap = 8;
  const boxHeight = 42;
  const boxWidth = (contentWidth - gap * (kpis.length - 1)) / kpis.length;

  kpis.forEach((kpi, index) => {
    const x = PAGE_MARGIN_X + index * (boxWidth + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.roundedRect(x, startY, boxWidth, boxHeight, 4, 4, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    const labelLines = doc.splitTextToSize(pdfSafeText(kpi.label), boxWidth - 12);
    doc.text(labelLines.slice(0, 2), x + 6, startY + 12);

    const tone = TONE_RGB[kpi.tone ?? "default"];
    doc.setFont("helvetica", "bold");
    doc.setFontSize(kpis.length > 4 ? 8 : 9.5);
    doc.setTextColor(tone[0], tone[1], tone[2]);
    const valueLines = doc.splitTextToSize(
      pdfSafeText(kpi.value),
      boxWidth - 12,
    );
    doc.text(valueLines.slice(0, 2), x + 6, startY + 27);

    if (kpi.hint) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(5.8);
      doc.setTextColor(148, 163, 184);
      const hint = pdfSafeText(kpi.hint);
      const hintLines = doc.splitTextToSize(hint, boxWidth - 12);
      if (hintLines.length > 0) {
        doc.text(hintLines[0] ?? "", x + 6, startY + boxHeight - 4);
      }
    }
  });

  return startY + boxHeight + 12;
}

function drawTable(
  doc: import("jspdf").jsPDF,
  autoTable: typeof import("jspdf-autotable").autoTable,
  table: ReportTable,
  startY: number,
): number {
  const fontSize = table.columns.length > 9 ? 6.4 : 7.4;

  const body =
    table.rows.length > 0
      ? table.rows.map((row) =>
          table.columns.map((column) =>
            pdfSafeText(formatReportCellValue(column, row[column.key] ?? null)),
          ),
        )
      : [
          [
            {
              content: "Tidak ada data untuk filter ini.",
              colSpan: table.columns.length,
              styles: { halign: "center" as const, fontStyle: "italic" as const },
            },
          ],
        ];

  const columnStyles: Record<
    number,
    { halign: "left" | "right" | "center"; cellWidth?: number }
  > = {};
  table.columns.forEach((column, index) => {
    columnStyles[index] = { halign: column.align ?? "left" };
  });

  autoTable(doc, {
    startY,
    head: [table.columns.map((column) => pdfSafeText(column.label))],
    body,
    foot: table.footer
      ? [
          table.columns.map((column, index) =>
            pdfSafeText(formatReportFooterCell(table, column, index)),
          ),
        ]
      : undefined,
    theme: "grid",
    margin: {
      top: 34,
      bottom: PAGE_MARGIN_BOTTOM,
      left: PAGE_MARGIN_X,
      right: PAGE_MARGIN_X,
    },
    styles: {
      font: "helvetica",
      fontSize,
      cellPadding: { top: 3.2, bottom: 3.2, left: 4, right: 4 },
      overflow: "linebreak",
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      valign: "middle",
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
  });

  const docWithTable = doc as unknown as {
    lastAutoTable?: { finalY?: number };
  };
  return docWithTable.lastAutoTable?.finalY ?? startY;
}

function drawNote(
  doc: import("jspdf").jsPDF,
  note: string,
  startY: number,
  contentWidth: number,
  pageHeight: number,
): number {
  const lines = doc.splitTextToSize(pdfSafeText(note), contentWidth);
  const needed = lines.length * 9 + 10;
  let y = startY + 14;
  if (y + needed > pageHeight - PAGE_MARGIN_BOTTOM) {
    doc.addPage();
    y = 42;
  }
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(lines, PAGE_MARGIN_X, y);
  return y + needed;
}

function drawSecondaryTable(
  doc: import("jspdf").jsPDF,
  autoTable: typeof import("jspdf-autotable").autoTable,
  secondary: SecondaryBlock,
  contentWidth: number,
): void {
  doc.addPage();
  let cursorY = 38;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText(secondary.title), PAGE_MARGIN_X, cursorY);

  cursorY += 15;
  if (secondary.description) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const descriptionLines = doc.splitTextToSize(
      pdfSafeText(secondary.description),
      contentWidth,
    );
    doc.text(descriptionLines, PAGE_MARGIN_X, cursorY);
    cursorY += descriptionLines.length * 10 + 6;
  }

  drawTable(doc, autoTable, secondary.table, cursorY);
}

/** Buat dan unduh laporan sebagai dokumen PDF (A4 landscape). */
export async function exportReportToPdf(result: ReportResult): Promise<void> {
  const [{ jsPDF }, autotableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autotableModule.default ?? autotableModule.autoTable;

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN_X * 2;

  // Header dokumen
  let cursorY = 36;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText(result.title), PAGE_MARGIN_X, cursorY);
  cursorY += 15;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const descriptionLines = doc.splitTextToSize(
    pdfSafeText(result.description),
    contentWidth,
  );
  doc.text(descriptionLines, PAGE_MARGIN_X, cursorY);
  cursorY += descriptionLines.length * 10 + 4;

  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const metaLines = doc.splitTextToSize(
    pdfSafeText(
      `Periode: ${result.periodLabel}   |   Filter: ${result.filterSummary.join(" | ")}`,
    ),
    contentWidth,
  );
  doc.text(metaLines, PAGE_MARGIN_X, cursorY);
  cursorY += metaLines.length * 10 + 2;

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    pdfSafeText(
      `Dibuat: ${formatDateTimeShort(new Date(result.generatedAt))}   |   Kategori: ${result.category}   |   Gudang Nimo`,
    ),
    PAGE_MARGIN_X,
    cursorY,
  );
  cursorY += 14;

  // KPI
  cursorY = drawKpiRow(doc, result.kpis, cursorY, contentWidth);

  // Tabel utama
  const mainFinalY = drawTable(doc, autoTable, result.table, cursorY);

  if (result.note) {
    drawNote(doc, result.note, mainFinalY, contentWidth, pageHeight);
  }

  if (result.secondary) {
    drawSecondaryTable(
      doc,
      autoTable,
      {
        title: result.secondary.title,
        description: result.secondary.description,
        table: result.secondary.table,
      },
      contentWidth,
    );
  }

  // Footer di setiap halaman
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      pdfSafeText(`Gudang Nimo - ${result.title}`),
      PAGE_MARGIN_X,
      pageHeight - 18,
    );
    doc.text(
      `Halaman ${page} dari ${pageCount}`,
      pageWidth - PAGE_MARGIN_X,
      pageHeight - 18,
      { align: "right" },
    );
  }

  doc.save(reportFileName(result, "pdf"));
}
