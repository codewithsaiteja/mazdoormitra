import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { formatINRPlain, calculateLedgerSummary, normalizeZero } from './wageCalculator.js';
import { MAZDOORMITRA_LOGO_DATA_URL } from '../lib/logoBase64.js';
import { getLanguageMeta } from '../i18n/config.js';
import {
  resolveLangCode,
  translate,
  formatLocalizedCurrency,
  formatLocalizedDeduction,
  formatLocalizedDate,
} from '../i18n/index.js';

let cachedLogoImage = null;
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  try {
    const img = new Image();
    img.src = MAZDOORMITRA_LOGO_DATA_URL;
    cachedLogoImage = img;
  } catch (e) {
    cachedLogoImage = null;
  }
}

function computeDeterministicEvidenceHash(log) {
  const input = `${log.slipId || ''}|${log.date || ''}|${log.dailyRateInr || 0}|${log.overtimeInr || 0}|${log.advanceInr || 0}|${log.transcript || ''}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return `${part1}${part2}`;
}

function sanitizePdfText(str) {
  if (!str) return '';
  return String(str)
    .replace(/₹/g, 'Rs. ')
    .replace(/✓/g, 'OK')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDeductionPlain(amount) {
  const rounded = normalizeZero(Math.round(normalizeZero(amount)));
  if (rounded <= 0) {
    return formatINRPlain(0);
  }
  return `-${formatINRPlain(rounded)}`;
}

function getCanvasFontFamily(langCode) {
  const base = resolveLangCode(langCode).split('-')[0];
  switch (base) {
    case 'te':
      return '"Noto Sans Telugu", "Noto Sans", sans-serif';
    case 'hi':
    case 'mr':
    case 'mai':
    case 'ne':
    case 'kok':
    case 'doi':
    case 'brx':
    case 'sa':
      return '"Noto Sans Devanagari", "Noto Sans", sans-serif';
    case 'ta':
      return '"Noto Sans Tamil", "Noto Sans", sans-serif';
    case 'bn':
    case 'as':
    case 'mni':
      return '"Noto Sans Bengali", "Noto Sans", sans-serif';
    case 'gu':
      return '"Noto Sans Gujarati", "Noto Sans", sans-serif';
    case 'kn':
      return '"Noto Sans Kannada", "Noto Sans", sans-serif';
    case 'ml':
      return '"Noto Sans Malayalam", "Noto Sans", sans-serif';
    case 'pa':
      return '"Noto Sans Gurmukhi", "Noto Sans", sans-serif';
    case 'or':
      return '"Noto Sans Oriya", "Noto Sans", sans-serif';
    case 'ur':
    case 'ks':
    case 'sd':
      return '"Noto Naskh Arabic", "Noto Sans", sans-serif';
    default:
      return '"Noto Sans", sans-serif';
  }
}

function wrapCanvasText(ctx, text, maxWidth) {
  const raw = String(text || '');
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function buildLocalizedCanvasPDF({
  doc,
  worker,
  contractor,
  workLogs,
  payments,
  effectiveSummary,
  langMeta,
  resolvedLang,
  docRef,
  reportDateLocalized,
}) {
  const widthPx = 1240;
  const heightPx = 1754;
  const marginX = 64;
  const usableW = widthPx - marginX * 2;
  const maxBodyY = heightPx - 90;
  const isRtl = langMeta.dir === 'rtl';
  const fontFamily = getCanvasFontFamily(resolvedLang);
  const t = (key, params = {}) => translate(resolvedLang, key, params);
  const fmtMoney = (amt) => formatLocalizedCurrency(amt, resolvedLang);
  const fmtDeduct = (amt) => formatLocalizedDeduction(amt, resolvedLang);
  const fmtDate = (d) => formatLocalizedDate(d, resolvedLang) || String(d || '');

  const pages = [];
  let canvas = null;
  let ctx = null;
  let cursorY = 0;

  const createNewPage = (includeHeaderBanner = false) => {
    canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, widthPx, heightPx);
    pages.push(canvas);

    if (includeHeaderBanner) {
      ctx.fillStyle = '#063B25';
      ctx.fillRect(0, 0, widthPx, 178);
      ctx.fillStyle = '#F28C28';
      ctx.fillRect(0, 174, widthPx, 4);

      if (cachedLogoImage && cachedLogoImage.complete && cachedLogoImage.naturalWidth > 0) {
        try {
          ctx.drawImage(cachedLogoImage, marginX, 28, 118, 118);
        } catch (e) {
          // Ignore image draw failure and keep text header
        }
      } else {
        ctx.fillStyle = '#075B35';
        ctx.fillRect(marginX, 28, 118, 118);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 54px ${fontFamily}`;
        ctx.fillText('MM', marginX + 18, 105);
      }

      const textX = marginX + 144;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 40px ${fontFamily}`;
      ctx.fillText(t('pdf.title'), textX, 74);

      ctx.fillStyle = '#A7F3D0';
      ctx.font = `600 20px ${fontFamily}`;
      ctx.fillText(t('pdf.tagline'), textX, 110);

      ctx.fillStyle = '#E5E7EB';
      ctx.font = `500 18px ${fontFamily}`;
      ctx.fillText(
        `${t('pdf.subtitle')} | ${t('pdf.languageLabel')}: ${langMeta.nativeName} (${langMeta.bcp47})`,
        textX,
        142
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 18px ${fontFamily}`;
      ctx.fillText(`${t('pdf.refIdLabel')}: ${docRef}`, widthPx - marginX, 64);
      ctx.fillText(`${t('pdf.generatedLabel')}: ${reportDateLocalized}`, widthPx - marginX, 96);
      ctx.fillStyle = '#FCD34D';
      ctx.fillText(t('pdf.auditRecordLabel'), widthPx - marginX, 128);
      ctx.textAlign = isRtl ? 'right' : 'left';
      cursorY = 208;
    } else {
      cursorY = 72;
    }
  };

  const ensureSpace = (neededPx) => {
    if (cursorY + neededPx > maxBodyY) {
      createNewPage(false);
    }
  };

  const drawText = (text, x, y, { color = '#18181B', font = `500 20px ${fontFamily}`, align } = {}) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = align || (isRtl ? 'right' : 'left');
    ctx.fillText(String(text || ''), x, y);
    ctx.restore();
  };

  createNewPage(true);

  // Worker & Contractor Info Box
  const infoBoxHeight = 186;
  ctx.fillStyle = '#FAFAF7';
  ctx.strokeStyle = '#D6D3D1';
  ctx.lineWidth = 2;
  ctx.fillRect(marginX, cursorY, usableW, infoBoxHeight);
  ctx.strokeRect(marginX, cursorY, usableW, infoBoxHeight);

  const halfW = usableW / 2;
  const col1X = isRtl ? marginX + usableW - 24 : marginX + 24;
  const col2X = isRtl ? marginX + halfW - 24 : marginX + halfW + 16;

  drawText(t('pdf.workerHeading'), col1X, cursorY + 34, { font: `700 21px ${fontFamily}`, color: '#063B25' });
  drawText(`${t('pdf.nameLabel')}: ${worker.name || t('common.worker')}`, col1X, cursorY + 68);
  drawText(`${t('pdf.tradeLabel')}: ${worker.trade || t('common.worker')}`, col1X, cursorY + 100);
  drawText(`${t('pdf.phoneLabel')}: ${worker.phone || '-'}`, col1X, cursorY + 132);
  drawText(`${t('pdf.upiLabel')}: ${worker.upiId || '-'}`, col1X, cursorY + 164);

  drawText(t('pdf.contractorScopeHeading'), col2X, cursorY + 34, { font: `700 21px ${fontFamily}`, color: '#063B25' });
  drawText(`${t('pdf.contractorLabel')}: ${contractor || t('hisaab.allContractors')}`, col2X, cursorY + 68);
  drawText(`${t('pdf.systemLabel')}: ${t('pdf.systemName')}`, col2X, cursorY + 100);
  drawText(`${t('pdf.shiftsCoveredLabel')}: ${workLogs.length} ${t('pdf.recordsUnit')}`, col2X, cursorY + 132);
  drawText(`${t('pdf.paymentsRecordedLabel')}: ${payments.length} ${t('pdf.recordsUnit')}`, col2X, cursorY + 164);

  cursorY += infoBoxHeight + 24;

  // 4 Summary Cards
  const gap = 16;
  const cardW = (usableW - gap * 3) / 4;
  const cardH = 104;
  const summaryCards = [
    {
      label: t('pdf.grossEarned'),
      val: fmtMoney(effectiveSummary.grossEarnings || 0),
      bg: '#F4F4F5',
      border: '#E4E4E7',
      labelColor: '#52525B',
      valColor: '#18181B',
    },
    {
      label: t('pdf.advances'),
      val: fmtDeduct(effectiveSummary.totalAdvances || 0),
      bg: '#FEF2F2',
      border: '#FECACA',
      labelColor: '#B91C1C',
      valColor: '#B91C1C',
    },
    {
      label: t('pdf.payments'),
      val: fmtMoney(effectiveSummary.totalPaymentsReceived || 0),
      bg: '#F0FDF4',
      border: '#BBF7D0',
      labelColor: '#075B35',
      valColor: '#075B35',
    },
    {
      label: t('pdf.outstanding'),
      val: fmtMoney(effectiveSummary.totalOutstandingBalance || 0),
      bg: '#063B25',
      border: '#075B35',
      labelColor: '#FCD34D',
      valColor: '#FFFFFF',
    },
  ];

  summaryCards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + gap);
    ctx.fillStyle = card.bg;
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.fillRect(cx, cursorY, cardW, cardH);
    ctx.strokeRect(cx, cursorY, cardW, cardH);

    const textAnchor = isRtl ? cx + cardW - 16 : cx + 16;
    drawText(card.label, textAnchor, cursorY + 34, {
      font: `700 15px ${fontFamily}`,
      color: card.labelColor,
    });
    drawText(card.val, textAnchor, cursorY + 78, {
      font: `800 28px ${fontFamily}`,
      color: card.valColor,
    });
  });

  cursorY += cardH + 28;

  // Work Slips Table Header
  const cols = [
    { label: t('pdf.colSlipId'), w: 145 },
    { label: t('pdf.colDate'), w: 118 },
    { label: t('pdf.colHours'), w: 100 },
    { label: t('pdf.colWage'), w: 105 },
    { label: t('pdf.colOtPay'), w: 100 },
    { label: t('pdf.colAdvance'), w: 105 },
    { label: t('pdf.colNetDue'), w: 115 },
    { label: t('pdf.colStatus'), w: 162 },
    { label: t('pdf.colContractor'), w: 162 },
  ];

  const drawTableHeader = () => {
    ensureSpace(64);
    ctx.fillStyle = '#075B35';
    ctx.fillRect(marginX, cursorY, usableW, 46);
    let x = marginX;
    cols.forEach((col) => {
      drawText(col.label, x + 8, cursorY + 30, {
        font: `700 16px ${fontFamily}`,
        color: '#FFFFFF',
        align: 'left',
      });
      x += col.w;
    });
    cursorY += 46;
  };

  drawTableHeader();

  workLogs.forEach((log, idx) => {
    if (cursorY + 46 > maxBodyY) {
      createNewPage(false);
      drawTableHeader();
    }
    ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1;
    ctx.fillRect(marginX, cursorY, usableW, 44);
    ctx.strokeRect(marginX, cursorY, usableW, 44);

    const statusKey = (log.status || 'PENDING').toUpperCase();
    const localizedStatus = t(`status.${statusKey}`) || statusKey;
    const cells = [
      log.slipId || '-',
      fmtDate(log.date),
      `${log.hours ?? 8}h + ${log.overtimeHours ?? 0}h`,
      fmtMoney(log.dailyRateInr ?? 0),
      fmtMoney(log.overtimeInr ?? 0),
      fmtDeduct(log.advanceInr ?? 0),
      fmtMoney(log.netDueInr ?? 0),
      localizedStatus,
      (log.contractorName || t('common.contractor')).split(' ')[0],
    ];

    let x = marginX;
    cells.forEach((cellVal, cIdx) => {
      const cellColor = cIdx === 5 && (log.advanceInr ?? 0) > 0 ? '#B91C1C' : cIdx === 6 ? '#075B35' : '#18181B';
      const cellWeight = cIdx === 0 || cIdx === 6 || cIdx === 7 ? '700' : '500';
      drawText(String(cellVal), x + 8, cursorY + 29, {
        font: `${cellWeight} 15px ${fontFamily}`,
        color: cellColor,
        align: 'left',
      });
      x += cols[cIdx].w;
    });
    cursorY += 44;
  });

  cursorY += 28;

  // Payments Table
  if (payments.length > 0) {
    ensureSpace(120);
    drawText(t('pdf.paymentsHeading'), isRtl ? marginX + usableW : marginX, cursorY, {
      font: `700 22px ${fontFamily}`,
      color: '#075B35',
    });
    cursorY += 16;

    const pCols = [
      { label: t('pdf.colDate'), w: 160 },
      { label: t('pdf.colContractor'), w: 260 },
      { label: t('pdf.colMethod'), w: 140 },
      { label: t('pdf.colReference'), w: 230 },
      { label: t('pdf.colAmount'), w: 152 },
      { label: t('pdf.colStatus'), w: 170 },
    ];

    ctx.fillStyle = '#0F766E';
    ctx.fillRect(marginX, cursorY, usableW, 42);
    let px = marginX;
    pCols.forEach((col) => {
      drawText(col.label, px + 8, cursorY + 27, {
        font: `700 16px ${fontFamily}`,
        color: '#FFFFFF',
        align: 'left',
      });
      px += col.w;
    });
    cursorY += 42;

    payments.forEach((p, idx) => {
      if (cursorY + 42 > maxBodyY) {
        createNewPage(false);
      }
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.strokeStyle = '#E4E4E7';
      ctx.fillRect(marginX, cursorY, usableW, 40);
      ctx.strokeRect(marginX, cursorY, usableW, 40);
      const pCells = [
        fmtDate(p.date),
        p.contractorName || t('common.contractor'),
        p.method || 'UPI',
        p.reference || '-',
        fmtMoney(p.amountInr ?? 0),
        t(`status.${(p.status || 'VERIFIED').toUpperCase()}`) || p.status || 'VERIFIED',
      ];
      let cx = marginX;
      pCells.forEach((val, cIdx) => {
        drawText(String(val), cx + 8, cursorY + 26, {
          font: `500 15px ${fontFamily}`,
          color: '#18181B',
          align: 'left',
        });
        cx += pCols[cIdx].w;
      });
      cursorY += 40;
    });
    cursorY += 28;
  }

  // Audit Log Section (with original Unicode transcripts!)
  ensureSpace(90);
  drawText(t('pdf.auditHeading'), isRtl ? marginX + usableW : marginX, cursorY, {
    font: `700 22px ${fontFamily}`,
    color: '#075B35',
  });
  cursorY += 18;

  for (const log of workLogs) {
    const rawTranscript = log.transcript || '-';
    ctx.font = `500 17px ${fontFamily}`;
    const transcriptLines = wrapCanvasText(
      ctx,
      `${t('pdf.transcriptLabel')} (${log.language || resolvedLang}): "${rawTranscript}"`,
      usableW - 36
    );

    let statusLine = t('pdf.statusPendingText');
    let statusColor = '#B45309';
    if (log.status === 'VERIFIED') {
      statusColor = '#075B35';
      statusLine = t('pdf.statusVerifiedText', {
        contractor: log.contractorName || t('common.contractor'),
        date: log.confirmedAt ? fmtDate(log.confirmedAt) : '-',
      });
    } else if (log.status === 'DISPUTED') {
      statusColor = '#B91C1C';
      statusLine = t('pdf.statusDisputedText', {
        reason: log.disputeReason || t('status.DISPUTED'),
        proposed: fmtMoney(log.disputedRate ?? log.netDueInr ?? 0),
        claim: fmtMoney(log.netDueInr ?? 0),
      });
    } else if (log.status === 'UNCONTESTED') {
      statusColor = '#0F766E';
      statusLine = t('pdf.statusUncontestedText');
    }

    const statusLines = wrapCanvasText(ctx, statusLine, usableW - 36);
    const boxH = 82 + transcriptLines.length * 26 + statusLines.length * 26;
    ensureSpace(boxH + 14);

    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1.5;
    ctx.fillRect(marginX, cursorY, usableW, boxH);
    ctx.strokeRect(marginX, cursorY, usableW, boxH);

    const anchorX = isRtl ? marginX + usableW - 18 : marginX + 18;
    drawText(`[${log.slipId}] ${fmtDate(log.date)} - ${log.site || ''}`, anchorX, cursorY + 30, {
      font: `700 18px ${fontFamily}`,
      color: '#18181B',
    });

    const digest = computeDeterministicEvidenceHash(log);
    const recordedAt = log.createdAt ? fmtDate(log.createdAt) : '-';
    const audioText = log.audioUrl ? t('pdf.audioAttached') : t('pdf.audioTranscriptOnly');
    drawText(
      `${t('pdf.evidenceDigestLabel')}: ${digest} | ${t('pdf.recordedLabel')}: ${recordedAt} | ${t('pdf.audioLabel')}: ${audioText}`,
      anchorX,
      cursorY + 56,
      { font: `500 14px ${fontFamily}`, color: '#52525B' }
    );

    let ty = cursorY + 86;
    transcriptLines.forEach((line) => {
      drawText(line, anchorX, ty, { font: `italic 17px ${fontFamily}`, color: '#27272A' });
      ty += 26;
    });
    statusLines.forEach((line) => {
      drawText(line, anchorX, ty, { font: `600 17px ${fontFamily}`, color: statusColor });
      ty += 26;
    });

    cursorY += boxH + 14;
  }

  // Localized Disclaimer Box
  ctx.font = `500 16px ${fontFamily}`;
  const disclaimerLines = wrapCanvasText(ctx, t('pdf.legalBody'), usableW - 36);
  const disclaimerH = 60 + disclaimerLines.length * 24;
  ensureSpace(disclaimerH + 20);

  ctx.fillStyle = '#FEFCE8';
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 1.5;
  ctx.fillRect(marginX, cursorY, usableW, disclaimerH);
  ctx.strokeRect(marginX, cursorY, usableW, disclaimerH);

  const discAnchorX = isRtl ? marginX + usableW - 18 : marginX + 18;
  drawText(t('pdf.legalTitle'), discAnchorX, cursorY + 30, {
    font: `700 17px ${fontFamily}`,
    color: '#92400E',
  });
  let dy = cursorY + 58;
  disclaimerLines.forEach((line) => {
    drawText(line, discAnchorX, dy, { font: `500 16px ${fontFamily}`, color: '#92400E' });
    dy += 24;
  });

  // Footer across all pages
  const totalPages = pages.length;
  pages.forEach((pgCanvas, idx) => {
    const pCtx = pgCanvas.getContext('2d');
    pCtx.save();
    pCtx.fillStyle = '#71717A';
    pCtx.font = `500 16px ${fontFamily}`;
    pCtx.textAlign = 'center';
    pCtx.fillText(
      t('pdf.pageFooter', { page: idx + 1, total: totalPages }),
      widthPx / 2,
      heightPx - 32
    );
    pCtx.restore();

    if (idx > 0) doc.addPage();
    const pageImg = pgCanvas.toDataURL('image/png');
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    doc.addImage(pageImg, 'PNG', 0, 0, pageW, pageH);
  });

  return doc;
}

export function buildDisputeProofPDFDoc({
  worker = {},
  contractor = null,
  workLogs = [],
  payments = [],
  summary = null,
  lang = 'en',
}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const resolvedLang = resolveLangCode(lang);
  const effectiveSummary = summary || calculateLedgerSummary(workLogs, payments, []);
  const langMeta = getLanguageMeta(resolvedLang);
  const docRef = `MM-PROOF-${Date.now().toString().slice(-8)}`;
  const reportDate = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const reportDateLocalized = formatLocalizedDate(new Date(), resolvedLang) || reportDate;
  const filename = `MazdoorMitra_WageStatement_${(worker.name || 'Worker').replace(/\s+/g, '_')}_${reportDate.replace(/\s+/g, '_')}.pdf`;

  doc.setProperties({
    title: translate(resolvedLang, 'pdf.title'),
    subject: translate(resolvedLang, 'pdf.subtitle'),
    creator: 'MazdoorMitra',
  });

  // Inside browser for non-Latin scripts, render crisp native-Unicode high-DPI canvas pages
  const canUseCanvas =
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    resolvedLang !== 'en';

  if (canUseCanvas) {
    buildLocalizedCanvasPDF({
      doc,
      worker,
      contractor,
      workLogs,
      payments,
      effectiveSummary,
      langMeta,
      resolvedLang,
      docRef,
      reportDateLocalized,
    });
    return { doc, filename };
  }

  // Vector Helvetica PDF path (used for English in browser & deterministic Node tests)
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const usableWidth = pageWidth - margin * 2; // 182mm

  const forestGreen = [20, 83, 45];
  const lightGreen = [240, 253, 244];
  const darkGray = [39, 39, 42];
  const borderGray = [228, 228, 231];
  const redAlert = [185, 28, 28];
  const amberPending = [180, 83, 9];
  const tealColor = [15, 118, 110];

  doc.setFillColor(...forestGreen);
  doc.rect(0, 0, pageWidth, 30, 'F');

  try {
    doc.addImage(MAZDOORMITRA_LOGO_DATA_URL, 'PNG', margin, 4, 22, 22);
  } catch (e) {
    // Graceful fallback if image decoding unsupported in minimal test context
  }

  const textStartX = margin + 26;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(sanitizePdfText(translate('en', 'pdf.title')), textStartX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(sanitizePdfText(translate('en', 'pdf.tagline')), textStartX, 18);
  doc.text(`Official Wage Statement | Language: ${langMeta.name} (${langMeta.bcp47})`, textStartX, 23.5);

  doc.setFontSize(8);
  doc.text(`${translate('en', 'pdf.refIdLabel')}: ${docRef}`, pageWidth - margin, 12, { align: 'right' });
  doc.text(`${translate('en', 'pdf.generatedLabel')}: ${reportDate}`, pageWidth - margin, 18, { align: 'right' });
  doc.text(sanitizePdfText(translate('en', 'pdf.auditRecordLabel')), pageWidth - margin, 23.5, { align: 'right' });

  doc.setTextColor(...darkGray);

  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(...borderGray);
  doc.roundedRect(margin, 35, usableWidth, 32, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(sanitizePdfText(translate('en', 'pdf.workerHeading')), margin + 4, 41);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(`${translate('en', 'pdf.nameLabel')}: ${sanitizePdfText(worker.name || 'Worker')}`, margin + 4, 47);
  doc.text(`${translate('en', 'pdf.tradeLabel')}: ${sanitizePdfText(worker.trade || 'Daily-Wage Worker')}`, margin + 4, 52);
  doc.text(`${translate('en', 'pdf.phoneLabel')}: ${sanitizePdfText(worker.phone || 'N/A')}`, margin + 4, 57);
  doc.text(`${translate('en', 'pdf.upiLabel')}: ${sanitizePdfText(worker.upiId || 'Not configured')}`, margin + 4, 62);

  const col2X = margin + 92;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(sanitizePdfText(translate('en', 'pdf.contractorScopeHeading')), col2X, 41);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const targetContractor = sanitizePdfText(contractor || 'All Registered Contractors');
  doc.text(`${translate('en', 'pdf.contractorLabel')}: ${targetContractor}`, col2X, 47);
  doc.text(`${translate('en', 'pdf.systemLabel')}: ${sanitizePdfText(translate('en', 'pdf.systemName'))}`, col2X, 52);
  doc.text(`${translate('en', 'pdf.shiftsCoveredLabel')}: ${workLogs.length} ${translate('en', 'pdf.recordsUnit')}`, col2X, 57);
  doc.text(`${translate('en', 'pdf.paymentsRecordedLabel')}: ${payments.length} receipt(s)`, col2X, 62);

  const summaryY = 72;
  const cardWidth = (usableWidth - 9) / 4;
  const cardHeight = 16;

  doc.setFillColor(245, 245, 245);
  doc.roundedRect(margin, summaryY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 100, 100);
  doc.text(sanitizePdfText(translate('en', 'pdf.grossEarned')), margin + 3, summaryY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...darkGray);
  doc.text(formatINRPlain(effectiveSummary.grossEarnings || 0), margin + 3, summaryY + 12);

  const c2X = margin + cardWidth + 3;
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(c2X, summaryY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
  doc.setFontSize(7.2);
  doc.setTextColor(...redAlert);
  doc.text(sanitizePdfText(translate('en', 'pdf.advances')), c2X + 3, summaryY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(formatDeductionPlain(effectiveSummary.totalAdvances || 0), c2X + 3, summaryY + 12);

  const c3X = margin + cardWidth * 2 + 6;
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(c3X, summaryY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
  doc.setFontSize(7.2);
  doc.setTextColor(...forestGreen);
  doc.text(sanitizePdfText(translate('en', 'pdf.payments')), c3X + 3, summaryY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(formatINRPlain(effectiveSummary.totalPaymentsReceived || 0), c3X + 3, summaryY + 12);

  const c4X = margin + cardWidth * 3 + 9;
  doc.setFillColor(...lightGreen);
  doc.setDrawColor(...forestGreen);
  doc.roundedRect(c4X, summaryY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
  doc.setFontSize(7.2);
  doc.setTextColor(...forestGreen);
  doc.text(sanitizePdfText(translate('en', 'pdf.outstanding')), c4X + 3, summaryY + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(formatINRPlain(effectiveSummary.totalOutstandingBalance || 0), c4X + 3, summaryY + 12);

  const tableRows = workLogs.map((log) => {
    let statusText = (log.status || 'PENDING').toUpperCase();
    if (statusText === 'VERIFIED') statusText = 'VERIFIED [OK]';
    else if (statusText === 'DISPUTED') statusText = 'DISPUTED [!]';
    else if (statusText === 'UNCONTESTED') statusText = 'UNCONTESTED';

    return [
      log.slipId || 'N/A',
      log.date || 'N/A',
      `${log.hours ?? 8}h + ${log.overtimeHours ?? 0}h`,
      formatINRPlain(log.dailyRateInr ?? 0),
      formatINRPlain(log.overtimeInr ?? 0),
      formatDeductionPlain(log.advanceInr ?? 0),
      formatINRPlain(log.netDueInr ?? 0),
      statusText,
      sanitizePdfText(log.contractorName?.split(' ')[0] || 'Contractor'),
    ];
  });

  doc.autoTable({
    startY: 93,
    head: [[
      translate('en', 'pdf.colSlipId'),
      translate('en', 'pdf.colDate'),
      translate('en', 'pdf.colHours'),
      translate('en', 'pdf.colWage'),
      translate('en', 'pdf.colOtPay'),
      translate('en', 'pdf.colAdvance'),
      translate('en', 'pdf.colNetDue'),
      translate('en', 'pdf.colStatus'),
      translate('en', 'pdf.colContractor'),
    ]],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: forestGreen,
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 7.2,
      textColor: darkGray,
      cellPadding: 2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold' },
      1: { cellWidth: 19 },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 17, halign: 'right' },
      4: { cellWidth: 17, halign: 'right' },
      5: { cellWidth: 18, halign: 'right', textColor: redAlert },
      6: { cellWidth: 19, halign: 'right', fontStyle: 'bold', textColor: forestGreen },
      7: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
      8: { cellWidth: 20 },
    },
    margin: { left: margin, right: margin },
  });

  let currentY = doc.lastAutoTable.finalY + 8;

  if (payments.length > 0) {
    if (currentY > pageHeight - 45) {
      doc.addPage();
      currentY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...forestGreen);
    doc.text(sanitizePdfText(translate('en', 'pdf.paymentsHeading')), margin, currentY);

    doc.autoTable({
      startY: currentY + 3,
      head: [[
        translate('en', 'pdf.colDate'),
        translate('en', 'pdf.colContractor'),
        translate('en', 'pdf.colMethod'),
        translate('en', 'pdf.colReference'),
        translate('en', 'pdf.colAmount'),
        translate('en', 'pdf.colStatus'),
      ]],
      body: payments.map((p) => [
        p.date || 'N/A',
        sanitizePdfText(p.contractorName || 'Contractor'),
        p.method || 'UPI',
        sanitizePdfText(p.reference || '-'),
        formatINRPlain(p.amountInr ?? 0),
        p.status || 'VERIFIED',
      ]),
      theme: 'grid',
      headStyles: { fillColor: tealColor, textColor: [255, 255, 255], fontSize: 7.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7.2, textColor: darkGray },
      margin: { left: margin, right: margin },
    });

    currentY = doc.lastAutoTable.finalY + 8;
  }

  if (currentY > pageHeight - 40) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...forestGreen);
  doc.text(sanitizePdfText(translate('en', 'pdf.auditHeading')), margin, currentY);
  currentY += 5;

  for (const log of workLogs) {
    const cleanTranscript = sanitizePdfText(log.transcript || 'Work shift recorded') || 'Non-ASCII script transcript stored in database';
    const transcriptLines = doc.splitTextToSize(`Transcript (${log.language || lang}): "${cleanTranscript}"`, usableWidth - 6);

    let statusLine = translate('en', 'pdf.statusPendingText');
    let statusColor = amberPending;
    if (log.status === 'VERIFIED') {
      statusColor = forestGreen;
      statusLine = translate('en', 'pdf.statusVerifiedText', {
        contractor: sanitizePdfText(log.contractorName),
        date: log.confirmedAt ? new Date(log.confirmedAt).toLocaleString('en-IN') : 'record',
      });
    } else if (log.status === 'DISPUTED') {
      statusColor = redAlert;
      statusLine = `Contractor Dispute: "${sanitizePdfText(log.disputeReason || 'Disputed')}"${
        log.disputedRate !== null && log.disputedRate !== undefined
          ? ` | Proposed Settlement: ${formatINRPlain(log.disputedRate)} (Original Claim: ${formatINRPlain(log.netDueInr)} preserved)`
          : ''
      }`;
    } else if (log.status === 'UNCONTESTED') {
      statusColor = tealColor;
      statusLine = translate('en', 'pdf.statusUncontestedText');
    }

    const statusWrapped = doc.splitTextToSize(statusLine, usableWidth - 6);
    const boxHeight = 14 + transcriptLines.length * 3.8 + statusWrapped.length * 3.8;

    if (currentY + boxHeight > pageHeight - 28) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...borderGray);
    doc.roundedRect(margin, currentY, usableWidth, boxHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...darkGray);
    doc.text(
      `[${log.slipId}] ${log.date} - ${sanitizePdfText(log.site || 'Site')}`,
      margin + 3,
      currentY + 5
    );

    const evidenceDigest = computeDeterministicEvidenceHash(log);
    const recordedAt = log.createdAt ? new Date(log.createdAt).toISOString() : 'N/A';
    const audioRef = log.audioUrl ? 'Attached Audio Recording' : 'Text/Transcript Stored';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(110, 110, 110);
    doc.text(
      `Evidence Digest: ${evidenceDigest} | Recorded: ${recordedAt} | Audio: ${audioRef}`,
      margin + 3,
      currentY + 9.2
    );

    doc.setTextColor(45, 45, 45);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.text(transcriptLines, margin + 3, currentY + 13.5);

    const afterTranscriptY = currentY + 13.5 + transcriptLines.length * 3.8;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...statusColor);
    doc.text(statusWrapped, margin + 3, afterTranscriptY);

    currentY += boxHeight + 3.5;
  }

  const disclaimerLines = doc.splitTextToSize(
    translate('en', 'pdf.legalBody'),
    usableWidth - 6
  );
  const disclaimerBoxHeight = 9 + disclaimerLines.length * 3.6;

  if (currentY + disclaimerBoxHeight > pageHeight - 14) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFillColor(254, 252, 232);
  doc.setDrawColor(253, 224, 71);
  doc.roundedRect(margin, currentY, usableWidth, disclaimerBoxHeight, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(146, 64, 14);
  doc.text(sanitizePdfText(translate('en', 'pdf.legalTitle')), margin + 3, currentY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(disclaimerLines, margin + 3, currentY + 9.5);

  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `MazdoorMitra Platform | Voice. Proof. Payment. Protection. | Page ${p} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  return { doc, filename };
}

export function generateDisputeProofPDF(params) {
  const { doc, filename } = buildDisputeProofPDFDoc(params);
  doc.save(filename);
  return filename;
}
