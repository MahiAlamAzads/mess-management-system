import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import { formatTaka, fromPaisa, toPaisa } from "./money";

export interface ReportPayload {
  scope: {
    label: string;
    startISO?: string;
    endISO?: string;
  };
  summary: {
    totalMembers: number;
    activeMembers: number;
    totalDeposited: number;
    totalRefunded?: number;
    totalDailyExpenses: number;
    totalSharedExpenses: number;
    totalUnpaidFines?: number;
    totalExpenses: number;
    totalOtherIncome: number;
    totalFinesAssigned: number;
    totalFinesCollected: number;
    totalMoneyRemaining: number;
  };
  memberBreakdown: Array<{
    fullName: string;
    status: string;
    previousMonthCarry?: number;
    openingBalance: number;
    totalDeposited: number;
    totalDailySpent: number;
    unpaidFinesInScope?: number;
    totalExpense?: number;
    totalFines: number;
    totalFinesPaid: number;
    outstandingFines: number;
    availableBalance: number;
  }>;
  sharedByCategory: Array<{
    label: string;
    amount: number;
  }>;
  details: {
    dailyExpenses: Array<{
      date: string;
      memberName: string;
      amount: number;
      note: string;
    }>;
    deposits: Array<{
      date: string;
      memberName: string;
      type?: "DEPOSIT" | "REFUND";
      amount: number;
      paymentMethod: string;
      reference: string;
      description: string;
    }>;
    fines: Array<{
      date: string;
      memberName: string;
      reason: string;
      amount: number;
      paidAmount: number;
      remainingAmount: number;
      status: string;
    }>;
    otherTransactions: Array<{
      date: string;
      type: string;
      title: string;
      category: string;
      amount: number;
      paidBy: string;
      description: string;
    }>;
  };
}

export interface MemberExportRow {
  fullName: string;
  phone?: string | null;
  joiningDate?: string;
  status: string;
  previousMonthCarry: number;
  totalDeposited: number;
  totalDailySpent: number;
  unpaidFinesInScope?: number;
  totalExpense?: number;
  outstandingFines: number;
  availableBalance: number;
}

interface PdfColumn {
  label: string;
  widthRatio: number;
  align?: "left" | "right" | "center";
}

interface PdfCell {
  text: string;
  color?: string;
  bold?: boolean;
}

interface PdfSummaryCard {
  label: string;
  value: string;
  color?: string;
}

interface BanglaPdfTableConfig {
  filename: string;
  title: string;
  subtitle: string;
  summaryCards: PdfSummaryCard[];
  columns: PdfColumn[];
  rows: PdfCell[][];
  footerRow?: PdfCell[];
  lang?: "en" | "bn";
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "report"
  );
}

function resolveCanvasFontFamily(): string {
  if (typeof window === "undefined") {
    return `"Noto Sans Bengali", "Segoe UI", sans-serif`;
  }
  const htmlStyle = window.getComputedStyle(document.documentElement);
  const bodyFont = window.getComputedStyle(document.body).fontFamily;
  const bengaliVar = htmlStyle.getPropertyValue("--font-bengali").trim();
  const sansVar = htmlStyle.getPropertyValue("--font-sans").trim();
  return [sansVar, bengaliVar, bodyFont, "Noto Sans Bengali", "Segoe UI", "sans-serif"]
    .filter(Boolean)
    .join(", ");
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(clipped + "…").width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return clipped + "…";
}

/**
 * Renders a crisp high-DPI multi-page A4 PDF using the browser's native
 * HarfBuzz / DirectWrite / CoreText complex-script text shaper via Canvas2D,
 * guaranteeing 100% accurate Bangla (যুক্তবর্ণ, ি-কার, ৳) rendering with
 * instant one-click PDF download.
 */
async function renderBanglaTablePDF(config: BanglaPdfTableConfig): Promise<void> {
  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready;
  }

  const fontFamily = resolveCanvasFontFamily();

  // A4 portrait in points (595.28 x 841.89) rendered at 2.5x retina scale
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const SCALE = 2.5;
  const MARGIN_X = 28;
  const MARGIN_TOP = 30;
  const MARGIN_BOTTOM = 32;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const ROW_H = 22;
  const HEADER_ROW_H = 25;

  const colWidths = config.columns.map((c) => c.widthRatio * CONTENT_W);
  const colXs: number[] = [];
  let cursorX = MARGIN_X;
  for (const w of colWidths) {
    colXs.push(cursorX);
    cursorX += w;
  }

  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });

  // Measure how many rows fit on page 1 vs subsequent pages
  const summaryBlockH = config.summaryCards.length > 0 ? 54 : 0;
  const firstPageTableStart = MARGIN_TOP + 54 + summaryBlockH + 8;
  const nextPageTableStart = MARGIN_TOP + 26;

  const usableFirst = PAGE_H - MARGIN_BOTTOM - firstPageTableStart - HEADER_ROW_H;
  const usableNext = PAGE_H - MARGIN_BOTTOM - nextPageTableStart - HEADER_ROW_H;

  const rowsPerFirst = Math.max(1, Math.floor(usableFirst / ROW_H));
  const rowsPerNext = Math.max(1, Math.floor(usableNext / ROW_H));

  // Paginate rows (reserve space for footerRow on the final page)
  const totalDataRows = config.rows.length;
  const hasFooter = Boolean(config.footerRow);
  const pages: Array<{ startIdx: number; endIdx: number; includeFooter: boolean }> = [];

  if (totalDataRows === 0) {
    pages.push({ startIdx: 0, endIdx: 0, includeFooter: hasFooter });
  } else {
    let idx = 0;
    while (idx < totalDataRows) {
      const isFirst = pages.length === 0;
      const cap = isFirst ? rowsPerFirst : rowsPerNext;
      const remaining = totalDataRows - idx;
      if (remaining < cap || (remaining === cap && !hasFooter)) {
        pages.push({
          startIdx: idx,
          endIdx: totalDataRows,
          includeFooter: hasFooter,
        });
        idx = totalDataRows;
      } else if (remaining === cap && hasFooter) {
        // Leave room for footer by moving last row + footer to next page if needed
        const take = Math.max(1, cap - 1);
        pages.push({ startIdx: idx, endIdx: idx + take, includeFooter: false });
        idx += take;
      } else {
        pages.push({ startIdx: idx, endIdx: idx + cap, includeFooter: false });
        idx += cap;
      }
    }
  }

  const drawRowCells = (
    ctx: CanvasRenderingContext2D,
    cells: PdfCell[],
    y: number,
    height: number,
    defaultFontSize: number,
    isBoldRow = false
  ) => {
    ctx.textBaseline = "middle";
    const midY = y + height / 2;

    for (let c = 0; c < config.columns.length; c++) {
      const col = config.columns[c];
      const cell = cells[c] ?? { text: "" };
      const x = colXs[c];
      const w = colWidths[c];
      const pad = 6;
      const weight = isBoldRow || cell.bold ? "700" : "400";
      ctx.font = `${weight} ${defaultFontSize}px ${fontFamily}`;
      ctx.fillStyle = cell.color || "#0f172a";

      const display = truncateText(ctx, cell.text, w - pad * 2);
      if (col.align === "right") {
        ctx.textAlign = "right";
        ctx.fillText(display, x + w - pad, midY);
      } else if (col.align === "center") {
        ctx.textAlign = "center";
        ctx.fillText(display, x + w / 2, midY);
      } else {
        ctx.textAlign = "left";
        ctx.fillText(display, x + pad, midY);
      }
    }
  };

  const isBn = config.lang === "bn";
  const generatedAt = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(new Date());

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageInfo = pages[pIdx];
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(PAGE_W * SCALE);
    canvas.height = Math.round(PAGE_H * SCALE);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to initialize canvas for PDF rendering.");

    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    let y = MARGIN_TOP;

    if (pIdx === 0) {
      // Title Banner
      ctx.fillStyle = "#047857";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `700 17px ${fontFamily}`;
      ctx.fillText(config.title, MARGIN_X, y);

      ctx.fillStyle = "#475569";
      ctx.font = `400 9.5px ${fontFamily}`;
      ctx.fillText(config.subtitle, MARGIN_X, y + 22);

      ctx.textAlign = "right";
      ctx.fillStyle = "#64748b";
      ctx.font = `400 8.5px ${fontFamily}`;
      ctx.fillText(
        `${isBn ? "তৈরি:" : "Generated:"} ${generatedAt}`,
        PAGE_W - MARGIN_X,
        y + 4
      );
      ctx.textAlign = "left";

      // Divider
      ctx.strokeStyle = "#d8e0ea";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y + 42);
      ctx.lineTo(PAGE_W - MARGIN_X, y + 42);
      ctx.stroke();

      y += 50;

      // Summary Strip
      if (config.summaryCards.length > 0) {
        const gap = 8;
        const count = config.summaryCards.length;
        const cardW = (CONTENT_W - gap * (count - 1)) / count;
        const cardH = 44;

        for (let i = 0; i < count; i++) {
          const card = config.summaryCards[i];
          const cx = MARGIN_X + i * (cardW + gap);
          ctx.fillStyle = "#f8fafc";
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.roundRect(cx, y, cardW, cardH, 6);
          ctx.fill();
          ctx.stroke();

          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillStyle = "#475569";
          ctx.font = `600 7.5px ${fontFamily}`;
          ctx.fillText(truncateText(ctx, card.label.toUpperCase(), cardW - 12), cx + 7, y + 7);

          ctx.fillStyle = card.color || "#0f172a";
          ctx.font = `700 11.5px ${fontFamily}`;
          ctx.fillText(truncateText(ctx, card.value, cardW - 12), cx + 7, y + 21);
        }

        y += cardH + 12;
      }
    } else {
      ctx.fillStyle = "#475569";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `600 9.5px ${fontFamily}`;
      ctx.fillText(
        `${config.title} (${isBn ? "চলমান" : "continued"})`,
        MARGIN_X,
        y
      );
      y += 22;
    }

    // Table Header Row
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(MARGIN_X, y, CONTENT_W, HEADER_ROW_H);
    drawRowCells(
      ctx,
      config.columns.map((c) => ({ text: c.label, color: "#ffffff", bold: true })),
      y,
      HEADER_ROW_H,
      8.5,
      true
    );
    y += HEADER_ROW_H;

    // Data Rows
    const slice = config.rows.slice(pageInfo.startIdx, pageInfo.endIdx);
    if (slice.length === 0 && pIdx === 0) {
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `400 10px ${fontFamily}`;
      ctx.fillText(
        isBn ? "প্রদর্শনের জন্য কোনো রেকর্ড নেই।" : "No records to display.",
        MARGIN_X + CONTENT_W / 2,
        y + 24
      );
      y += 48;
    } else {
      for (let r = 0; r < slice.length; r++) {
        if (r % 2 === 1) {
          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(MARGIN_X, y, CONTENT_W, ROW_H);
        }
        drawRowCells(ctx, slice[r], y, ROW_H, 9, false);

        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, y + ROW_H);
        ctx.lineTo(MARGIN_X + CONTENT_W, y + ROW_H);
        ctx.stroke();

        y += ROW_H;
      }
    }

    // Footer Grand Total Row
    if (pageInfo.includeFooter && config.footerRow) {
      ctx.fillStyle = "#ecfdf5";
      ctx.fillRect(MARGIN_X, y, CONTENT_W, HEADER_ROW_H);
      ctx.strokeStyle = "#047857";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y);
      ctx.lineTo(MARGIN_X + CONTENT_W, y);
      ctx.stroke();

      drawRowCells(ctx, config.footerRow, y, HEADER_ROW_H, 9.2, true);
    }

    // Page Footer
    ctx.fillStyle = "#94a3b8";
    ctx.font = `400 8px ${fontFamily}`;
    ctx.textBaseline = "bottom";
    ctx.textAlign = "left";
    ctx.fillText(
      isBn ? "মেসখাতা · মেস ম্যানেজমেন্ট সিস্টেম" : "MessKhata · Mess Management System",
      MARGIN_X,
      PAGE_H - 12
    );
    ctx.textAlign = "right";
    ctx.fillText(
      isBn ? `পৃষ্ঠা ${pIdx + 1} / ${pages.length}` : `Page ${pIdx + 1} of ${pages.length}`,
      PAGE_W - MARGIN_X,
      PAGE_H - 12
    );

    if (pIdx > 0) doc.addPage();
    doc.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, PAGE_W, PAGE_H);
  }

  doc.save(config.filename);
}

export async function exportMembersToPDF(
  members: MemberExportRow[],
  meta: { scopeLabel: string; filterSummary: string; lang?: "en" | "bn" }
): Promise<void> {
  const isBn = meta.lang === "bn";
  let carryPaisa = 0;
  let depPaisa = 0;
  let expPaisa = 0;
  let balPaisa = 0;

  for (const m of members) {
    carryPaisa += toPaisa(m.previousMonthCarry);
    depPaisa += toPaisa(m.totalDeposited);
    expPaisa += toPaisa(m.totalExpense ?? m.totalDailySpent);
    balPaisa += toPaisa(m.availableBalance);
  }

  await renderBanglaTablePDF({
    lang: meta.lang,
    filename: `mess-members-${slugify(meta.scopeLabel)}.pdf`,
    title: isBn
      ? "মেসখাতা — সদস্য আর্থিক লেজার"
      : "MessKhata — Member Financial Ledger",
    subtitle: isBn
      ? `সময়কাল: ${meta.scopeLabel} · ${meta.filterSummary} (${members.length} জন সদস্য)`
      : `Period: ${meta.scopeLabel} · ${meta.filterSummary} (${members.length} members)`,
    summaryCards: [
      {
        label: isBn ? "আগের জের" : "Prev. Carry",
        value: formatTaka(fromPaisa(carryPaisa), { showSign: true }),
        color: carryPaisa < 0 ? "#b91c1c" : carryPaisa > 0 ? "#047857" : "#0f172a",
      },
      {
        label: isBn ? "মোট জমা" : "Deposited",
        value: formatTaka(fromPaisa(depPaisa)),
        color: "#047857",
      },
      {
        label: isBn ? "মোট খরচ (জরিমানাসহ)" : "Total Expense",
        value: formatTaka(fromPaisa(expPaisa)),
      },
      {
        label: isBn ? "বর্তমান ব্যালেন্স" : "Available Balance",
        value: formatTaka(fromPaisa(balPaisa)),
        color: balPaisa < 0 ? "#b91c1c" : "#047857",
      },
    ],
    columns: [
      { label: "#", widthRatio: 0.06, align: "center" },
      { label: isBn ? "সদস্য" : "Member (সদস্য)", widthRatio: 0.28, align: "left" },
      { label: isBn ? "অবস্থা" : "Status", widthRatio: 0.1, align: "center" },
      { label: isBn ? "আগের জের" : "Prev. Carry", widthRatio: 0.13, align: "right" },
      { label: isBn ? "মোট জমা" : "Deposited", widthRatio: 0.14, align: "right" },
      { label: isBn ? "মোট খরচ" : "Total Expense", widthRatio: 0.14, align: "right" },
      { label: isBn ? "ব্যালেন্স" : "Balance", widthRatio: 0.15, align: "right" },
    ],
    rows: members.map((m, idx) => {
      const exp = m.totalExpense ?? m.totalDailySpent;
      const unpaid = m.unpaidFinesInScope ?? 0;
      return [
        { text: `${idx + 1}`, color: "#64748b" },
        { text: m.fullName, bold: true },
        {
          text:
            m.status === "ACTIVE"
              ? isBn
                ? "সক্রিয়"
                : "Active"
              : isBn
                ? "নিষ্ক্রিয়"
                : "Inactive",
          color: m.status === "ACTIVE" ? "#047857" : "#64748b",
        },
        {
          text: formatTaka(m.previousMonthCarry, { showSign: true }),
          color:
            m.previousMonthCarry < 0
              ? "#b91c1c"
              : m.previousMonthCarry > 0
                ? "#047857"
                : "#64748b",
        },
        { text: formatTaka(m.totalDeposited) },
        {
          text:
            unpaid > 0
              ? `${formatTaka(exp)} (+${formatTaka(unpaid)} ${isBn ? "জরি." : "fine"})`
              : formatTaka(exp),
        },
        {
          text: formatTaka(m.availableBalance),
          color: m.availableBalance < 0 ? "#b91c1c" : "#047857",
          bold: true,
        },
      ];
    }),
    footerRow: [
      { text: "" },
      { text: isBn ? `মোট (${members.length} জন)` : `Total (${members.length})`, bold: true },
      { text: "" },
      {
        text: formatTaka(fromPaisa(carryPaisa), { showSign: true }),
        color: carryPaisa < 0 ? "#b91c1c" : "#047857",
      },
      { text: formatTaka(fromPaisa(depPaisa)), color: "#047857" },
      { text: formatTaka(fromPaisa(expPaisa)) },
      {
        text: formatTaka(fromPaisa(balPaisa)),
        color: balPaisa < 0 ? "#b91c1c" : "#047857",
      },
    ],
  });
}

export function exportMembersToExcel(
  members: MemberExportRow[],
  meta: { scopeLabel: string; filterSummary: string; lang?: "en" | "bn" }
): void {
  const isBn = meta.lang === "bn";
  const wb = XLSX.utils.book_new();

  let carryPaisa = 0;
  let depPaisa = 0;
  let dailyPaisa = 0;
  let unpaidFinePaisa = 0;
  let expPaisa = 0;
  let balPaisa = 0;

  const rows = members.map((m, idx) => {
    const unpaidInScope = m.unpaidFinesInScope ?? 0;
    const totalExp = m.totalExpense ?? m.totalDailySpent;
    carryPaisa += toPaisa(m.previousMonthCarry);
    depPaisa += toPaisa(m.totalDeposited);
    dailyPaisa += toPaisa(m.totalDailySpent);
    unpaidFinePaisa += toPaisa(unpaidInScope);
    expPaisa += toPaisa(totalExp);
    balPaisa += toPaisa(m.availableBalance);

    if (isBn) {
      return {
        "ক্রমিক": idx + 1,
        "সদস্য": m.fullName,
        "ফোন": m.phone ?? "",
        "অবস্থা": m.status === "ACTIVE" ? "সক্রিয়" : "নিষ্ক্রিয়",
        "আগের জের (৳)": m.previousMonthCarry,
        "মোট জমা (৳)": m.totalDeposited,
        "দৈনিক খরচ (৳)": m.totalDailySpent,
        "অপরিশোধিত জরিমানা (৳)": unpaidInScope,
        "মোট খরচ (৳)": totalExp,
        "বর্তমান ব্যালেন্স (৳)": m.availableBalance,
      };
    }

    return {
      "#": idx + 1,
      "Member (সদস্য)": m.fullName,
      Phone: m.phone ?? "",
      Status: m.status,
      "Prev. Carry (৳)": m.previousMonthCarry,
      "Deposited (৳)": m.totalDeposited,
      "Daily Spent (৳)": m.totalDailySpent,
      "Unpaid Fine in Expense (৳)": unpaidInScope,
      "Total Expense (৳)": totalExp,
      "Available Balance (৳)": m.availableBalance,
    };
  });

  if (isBn) {
    rows.push({
      "ক্রমিক": members.length,
      "সদস্য": "মোট",
      "ফোন": "",
      "অবস্থা": "",
      "আগের জের (৳)": fromPaisa(carryPaisa),
      "মোট জমা (৳)": fromPaisa(depPaisa),
      "দৈনিক খরচ (৳)": fromPaisa(dailyPaisa),
      "অপরিশোধিত জরিমানা (৳)": fromPaisa(unpaidFinePaisa),
      "মোট খরচ (৳)": fromPaisa(expPaisa),
      "বর্তমান ব্যালেন্স (৳)": fromPaisa(balPaisa),
    });
  } else {
    rows.push({
      "#": members.length,
      "Member (সদস্য)": "TOTAL (মোট)",
      Phone: "",
      Status: "",
      "Prev. Carry (৳)": fromPaisa(carryPaisa),
      "Deposited (৳)": fromPaisa(depPaisa),
      "Daily Spent (৳)": fromPaisa(dailyPaisa),
      "Unpaid Fine in Expense (৳)": fromPaisa(unpaidFinePaisa),
      "Total Expense (৳)": fromPaisa(expPaisa),
      "Available Balance (৳)": fromPaisa(balPaisa),
    });
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 15 },
    { wch: 10 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 22 },
    { wch: 16 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, isBn ? "সদস্য লেজার" : "Members Ledger");

  const metaSheet = XLSX.utils.aoa_to_sheet(
    isBn
      ? [
          ["মেসখাতা — সদস্য আর্থিক লেজার"],
          ["সময়কাল", meta.scopeLabel],
          ["ফিল্টার", meta.filterSummary],
          ["মোট সদস্য", members.length],
          ["আগের জের (৳)", fromPaisa(carryPaisa)],
          ["মোট জমা (৳)", fromPaisa(depPaisa)],
          ["মোট খরচ (৳)", fromPaisa(expPaisa)],
          ["বর্তমান ব্যালেন্স (৳)", fromPaisa(balPaisa)],
        ]
      : [
          ["MessKhata — Member Financial Ledger"],
          ["Period", meta.scopeLabel],
          ["Filter", meta.filterSummary],
          ["Exported Members", members.length],
          ["Total Prev. Carry (৳)", fromPaisa(carryPaisa)],
          ["Total Deposited (৳)", fromPaisa(depPaisa)],
          ["Total Expense (৳)", fromPaisa(expPaisa)],
          ["Total Available Balance (৳)", fromPaisa(balPaisa)],
        ]
  );
  metaSheet["!cols"] = [{ wch: 26 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, metaSheet, isBn ? "সারসংক্ষেপ" : "Summary");

  XLSX.writeFile(wb, `mess-members-${slugify(meta.scopeLabel)}.xlsx`);
}

export async function exportReportToPDF(
  report: ReportPayload,
  lang: "en" | "bn" = "en"
): Promise<void> {
  const isBn = lang === "bn";
  const dateRange =
    report.scope.startISO && report.scope.endISO
      ? `${report.scope.startISO} to ${report.scope.endISO}`
      : isBn
        ? "সব সময়"
        : "All Time";

  let carryPaisa = 0;
  let depPaisa = 0;
  let expPaisa = 0;
  let balPaisa = 0;

  for (const m of report.memberBreakdown) {
    carryPaisa += toPaisa(m.previousMonthCarry ?? 0);
    depPaisa += toPaisa(m.totalDeposited);
    expPaisa += toPaisa(m.totalExpense ?? m.totalDailySpent);
    balPaisa += toPaisa(m.availableBalance);
  }

  await renderBanglaTablePDF({
    lang,
    filename: `mess-report-${slugify(report.scope.label)}.pdf`,
    title: isBn
      ? "মেসখাতা — মাসিক আর্থিক রিপোর্ট"
      : "MessKhata — Monthly Financial Report",
    subtitle: isBn
      ? `সময়কাল: ${report.scope.label} (${dateRange}) · সক্রিয় সদস্য: ${report.summary.activeMembers}/${report.summary.totalMembers}`
      : `Period: ${report.scope.label} (${dateRange}) · Active Members: ${report.summary.activeMembers}/${report.summary.totalMembers}`,
    summaryCards: [
      {
        label: isBn ? "নিট জমা" : "Net Deposits",
        value: formatTaka(report.summary.totalDeposited),
        color: "#047857",
      },
      {
        label: isBn ? "মোট খরচ" : "Total Expenses",
        value: formatTaka(report.summary.totalExpenses),
      },
      {
        label: isBn ? "শেয়ার্ড বিল" : "Shared Bills",
        value: formatTaka(report.summary.totalSharedExpenses),
      },
      {
        label: isBn ? "জরিমানা আদায়" : "Fines Collected",
        value: formatTaka(report.summary.totalFinesCollected),
      },
      {
        label: isBn ? "মেস ফান্ড অবশিষ্ট" : "Mess Fund Left",
        value: formatTaka(report.summary.totalMoneyRemaining),
        color: report.summary.totalMoneyRemaining < 0 ? "#b91c1c" : "#047857",
      },
    ],
    columns: [
      { label: "#", widthRatio: 0.06, align: "center" },
      { label: isBn ? "সদস্য" : "Member (সদস্য)", widthRatio: 0.3, align: "left" },
      { label: isBn ? "আগের জের" : "Prev. Carry", widthRatio: 0.15, align: "right" },
      { label: isBn ? "মোট জমা" : "Deposited", widthRatio: 0.16, align: "right" },
      { label: isBn ? "মোট খরচ" : "Total Expense", widthRatio: 0.16, align: "right" },
      { label: isBn ? "ব্যালেন্স" : "Balance", widthRatio: 0.17, align: "right" },
    ],
    rows: report.memberBreakdown.map((m, idx) => {
      const exp = m.totalExpense ?? m.totalDailySpent;
      const unpaid = m.unpaidFinesInScope ?? 0;
      return [
        { text: `${idx + 1}`, color: "#64748b" },
        { text: m.fullName, bold: true },
        {
          text: formatTaka(m.previousMonthCarry ?? 0, { showSign: true }),
          color:
            (m.previousMonthCarry ?? 0) < 0
              ? "#b91c1c"
              : (m.previousMonthCarry ?? 0) > 0
                ? "#047857"
                : "#64748b",
        },
        { text: formatTaka(m.totalDeposited) },
        {
          text:
            unpaid > 0
              ? `${formatTaka(exp)} (+${formatTaka(unpaid)} ${isBn ? "জরি." : "fine"})`
              : formatTaka(exp),
        },
        {
          text: formatTaka(m.availableBalance),
          color: m.availableBalance < 0 ? "#b91c1c" : "#047857",
          bold: true,
        },
      ];
    }),
    footerRow: [
      { text: "" },
      {
        text: isBn
          ? `মোট (${report.memberBreakdown.length} জন)`
          : `Total (${report.memberBreakdown.length})`,
        bold: true,
      },
      {
        text: formatTaka(fromPaisa(carryPaisa), { showSign: true }),
        color: carryPaisa < 0 ? "#b91c1c" : "#047857",
      },
      { text: formatTaka(fromPaisa(depPaisa)), color: "#047857" },
      { text: formatTaka(fromPaisa(expPaisa)) },
      {
        text: formatTaka(fromPaisa(balPaisa)),
        color: balPaisa < 0 ? "#b91c1c" : "#047857",
      },
    ],
  });
}

export function exportReportToExcel(
  report: ReportPayload,
  lang: "en" | "bn" = "en"
) {
  const isBn = lang === "bn";
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const dateRange =
    report.scope.startISO && report.scope.endISO
      ? `${report.scope.startISO} – ${report.scope.endISO}`
      : isBn
        ? "সব সময়"
        : "All Time";

  const summaryRows = isBn
    ? [
        ["মেসখাতা — মাসিক আর্থিক রিপোর্ট"],
        ["সময়কাল", report.scope.label],
        ["তারিখের ব্যাপ্তি", dateRange],
        [],
        ["বিবরণ", "পরিমাণ (৳)"],
        ["সক্রিয় সদস্য", report.summary.activeMembers],
        ["মোট সদস্য", report.summary.totalMembers],
        ["নিট টাকা জমা", report.summary.totalDeposited],
        ["মোট টাকা ফেরত", report.summary.totalRefunded ?? 0],
        ["মোট দৈনিক খরচ", report.summary.totalDailyExpenses],
        ["মোট শেয়ার্ড খরচ", report.summary.totalSharedExpenses],
        ["খরচে যুক্ত বাকি জরিমানা", report.summary.totalUnpaidFines ?? 0],
        ["সর্বমোট খরচ", report.summary.totalExpenses],
        ["অন্যান্য আয়", report.summary.totalOtherIncome],
        ["মোট ধার্য জরিমানা", report.summary.totalFinesAssigned],
        ["মোট আদায় জরিমানা", report.summary.totalFinesCollected],
        ["মেস ফান্ডে অবশিষ্ট", report.summary.totalMoneyRemaining],
      ]
    : [
        ["MessKhata Monthly Financial Report"],
        ["Period", report.scope.label],
        ["Date Range", dateRange],
        [],
        ["Metric", "Value (BDT)"],
        ["Active Members", report.summary.activeMembers],
        ["Total Members", report.summary.totalMembers],
        ["Net Member Deposits", report.summary.totalDeposited],
        ["Total Deposit Refunds", report.summary.totalRefunded ?? 0],
        ["Total Daily Member Spending", report.summary.totalDailyExpenses],
        ["Total Shared Mess Expenses", report.summary.totalSharedExpenses],
        ["Unpaid Fines Added to Expenses", report.summary.totalUnpaidFines ?? 0],
        ["Total Combined Expenses", report.summary.totalExpenses],
        ["Total Other Income", report.summary.totalOtherIncome],
        ["Total Fines Assigned", report.summary.totalFinesAssigned],
        ["Total Fines Collected", report.summary.totalFinesCollected],
        ["Remaining Mess Fund", report.summary.totalMoneyRemaining],
      ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 30 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, isBn ? "সারসংক্ষেপ" : "Summary");

  // Sheet 2: Member Breakdown
  const wsMembers = XLSX.utils.json_to_sheet(
    report.memberBreakdown.map((m, idx) =>
      isBn
        ? {
            "ক্রমিক": idx + 1,
            "সদস্য": m.fullName,
            "অবস্থা": m.status === "ACTIVE" ? "সক্রিয়" : "নিষ্ক্রিয়",
            "আগের জের (৳)": m.previousMonthCarry ?? 0,
            "প্রারম্ভিক (৳)": m.openingBalance,
            "মোট জমা (৳)": m.totalDeposited,
            "দৈনিক খরচ (৳)": m.totalDailySpent,
            "অপরিশোধিত জরিমানা (৳)": m.unpaidFinesInScope ?? 0,
            "মোট খরচ (৳)": m.totalExpense ?? m.totalDailySpent,
            "ধার্য জরিমানা (৳)": m.totalFines,
            "জরিমানা পরিশোধ (৳)": m.totalFinesPaid,
            "বর্তমান ব্যালেন্স (৳)": m.availableBalance,
          }
        : {
            "#": idx + 1,
            "Member (সদস্য)": m.fullName,
            Status: m.status,
            "Prev. Month Carry (৳)": m.previousMonthCarry ?? 0,
            "Opening Balance (৳)": m.openingBalance,
            "Deposited (৳)": m.totalDeposited,
            "Daily Spent (৳)": m.totalDailySpent,
            "Unpaid Fine in Expense (৳)": m.unpaidFinesInScope ?? 0,
            "Total Expense (৳)": m.totalExpense ?? m.totalDailySpent,
            "Fines Assigned (৳)": m.totalFines,
            "Fines Paid (৳)": m.totalFinesPaid,
            "Available Balance (৳)": m.availableBalance,
          }
    )
  );
  wsMembers["!cols"] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 10 },
    { wch: 18 },
    { wch: 18 },
    { wch: 15 },
    { wch: 15 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMembers, isBn ? "সদস্য লেজার" : "Member Ledger");

  // Sheet 3: Daily Expenses
  const wsDaily = XLSX.utils.json_to_sheet(
    report.details.dailyExpenses.map((e) =>
      isBn
        ? {
            "তারিখ": e.date,
            "সদস্য": e.memberName,
            "পরিমাণ (৳)": e.amount,
            "নোট": e.note,
          }
        : {
            Date: e.date,
            "Member (সদস্য)": e.memberName,
            "Amount (৳)": e.amount,
            Note: e.note,
          }
    )
  );
  XLSX.utils.book_append_sheet(wb, wsDaily, isBn ? "দৈনিক খরচ" : "Daily Expenses");

  // Sheet 4: Deposits & Refunds
  const wsDeposits = XLSX.utils.json_to_sheet(
    report.details.deposits.map((d) =>
      isBn
        ? {
            "তারিখ": d.date,
            "সদস্য": d.memberName,
            "ধরন": d.type === "REFUND" ? "টাকা ফেরত" : "টাকা জমা",
            "পরিমাণ (৳)": d.amount,
            "মাধ্যম": d.paymentMethod,
            "রেফারেন্স": d.reference,
            "বিবরণ": d.description,
          }
        : {
            Date: d.date,
            "Member (সদস্য)": d.memberName,
            Type: d.type === "REFUND" ? "Refund (ফেরত)" : "Deposit (জমা)",
            "Amount (৳)": d.amount,
            Method: d.paymentMethod,
            Reference: d.reference,
            Description: d.description,
          }
    )
  );
  XLSX.utils.book_append_sheet(wb, wsDeposits, isBn ? "জমা ও ফেরত" : "Deposits & Refunds");

  // Sheet 5: Fines
  const wsFines = XLSX.utils.json_to_sheet(
    report.details.fines.map((f) =>
      isBn
        ? {
            "তারিখ": f.date,
            "সদস্য": f.memberName,
            "কারণ": f.reason,
            "জরিমানা (৳)": f.amount,
            "পরিশোধ (৳)": f.paidAmount,
            "বাকি (৳)": f.remainingAmount,
            "অবস্থা": f.status === "PAID" ? "পরিশোধিত" : f.status === "PARTIAL" ? "আংশিক" : "বাকি",
          }
        : {
            Date: f.date,
            "Member (সদস্য)": f.memberName,
            Reason: f.reason,
            "Fine Amount (৳)": f.amount,
            "Paid (৳)": f.paidAmount,
            "Remaining (৳)": f.remainingAmount,
            Status: f.status,
          }
    )
  );
  XLSX.utils.book_append_sheet(wb, wsFines, isBn ? "জরিমানা" : "Fines");

  // Sheet 6: Shared Expenses & Other Income
  const wsOther = XLSX.utils.json_to_sheet(
    report.details.otherTransactions.map((t) =>
      isBn
        ? {
            "তারিখ": t.date,
            "ধরন": t.type === "INCOME" ? "আয়" : "খরচ",
            "শিরোনাম": t.title,
            "ক্যাটাগরি": t.category,
            "পরিমাণ (৳)": t.amount,
            "পরিশোধকারী": t.paidBy,
            "বিবরণ": t.description,
          }
        : {
            Date: t.date,
            Type: t.type,
            Title: t.title,
            Category: t.category,
            "Amount (৳)": t.amount,
            "Paid By": t.paidBy,
            Description: t.description,
          }
    )
  );
  XLSX.utils.book_append_sheet(wb, wsOther, isBn ? "শেয়ার্ড ও অন্যান্য" : "Shared & Other");

  XLSX.writeFile(wb, `mess-report-${slugify(report.scope.label)}.xlsx`);
}
