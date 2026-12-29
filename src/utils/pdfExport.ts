import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';

export type PagesPerSheet = 1 | 2 | 4;

export interface ExportPdfOptions {
  elements: HTMLElement[];
  fileName: string;
  paperWidthMm?: number;
  paperHeightMm?: number;
  orientation?: 'portrait' | 'landscape';
  marginMm?: number;
  pagesPerSheet?: PagesPerSheet;
  /**
   * Jika true (mode tetap 1/2/3 Lembar), setiap elemen .bulletin-sheet dipastikan
   * pas 1 halaman penuh proporsional (fit-to-page) agar tidak pernah tumpah atau terbelah
   * di ukuran kertas & orientasi apa pun.
   */
  forceFitEachElement?: boolean;
}

export interface ExportPdfResult {
  pageCount: number;
  physicalSheetCount: number;
  fileName: string;
}

interface VerticalInterval {
  top: number;
  bottom: number;
  keepWithNext?: boolean;
}

interface SavedInlineStyle {
  el: HTMLElement;
  width: string;
  maxWidth: string;
  minWidth: string;
  overflow: string;
  overflowX: string;
  overflowY: string;
  boxShadow: string;
  borderRadius: string;
  borderWidth: string;
}

// Lebar standar cetak 96 DPI (konsisten tanpa terpengaruh layar HP / Zoom 75% / 125%)
function getCanonicalWidthPx(orientation: 'portrait' | 'landscape'): number {
  return orientation === 'landscape' ? 1123 : 794;
}

function shouldIncludePrintNode(node: HTMLElement): boolean {
  if (!node || typeof node.classList === 'undefined') return true;
  return !node.classList.contains('no-print');
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 15000);
}

function getGridForNup(
  pagesPerSheet: PagesPerSheet,
  orientation: 'portrait' | 'landscape'
): { cols: number; rows: number } {
  if (pagesPerSheet === 1) return { cols: 1, rows: 1 };
  if (pagesPerSheet === 2) {
    return orientation === 'landscape' ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
  }
  return { cols: 2, rows: 2 };
}

function mergeIntervals(intervals: VerticalInterval[]): VerticalInterval[] {
  if (intervals.length <= 1) return intervals;
  const sorted = [...intervals].sort((a, b) => a.top - b.top);
  const merged: VerticalInterval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    const last = merged[merged.length - 1];
    if (curr.top <= last.bottom + 2) {
      last.bottom = Math.max(last.bottom, curr.bottom);
      last.keepWithNext = Boolean(last.keepWithNext && curr.keepWithNext);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function isHiddenNoPrintAncestor(node: HTMLElement, root: HTMLElement): boolean {
  let curr: HTMLElement | null = node;
  while (curr && curr !== root) {
    if (curr.classList?.contains('no-print')) return true;
    curr = curr.parentElement;
  }
  return false;
}

/**
 * Mengunci sementara lebar lembar ke lebar standar cetak dan membuka penuh
 * kontainer scrollable (overflow-x-auto / overflow-hidden) agar tidak ada
 * kolom tabel atau sisi kanan grafik yang terpotong saat dirender ke PDF.
 */
function prepareElementForCapture(
  root: HTMLElement,
  canonicalWidthPx: number
): SavedInlineStyle[] {
  const saved: SavedInlineStyle[] = [];
  const remember = (el: HTMLElement) => {
    saved.push({
      el,
      width: el.style.width,
      maxWidth: el.style.maxWidth,
      minWidth: el.style.minWidth,
      overflow: el.style.overflow,
      overflowX: el.style.overflowX,
      overflowY: el.style.overflowY,
      boxShadow: el.style.boxShadow,
      borderRadius: el.style.borderRadius,
      borderWidth: el.style.borderWidth,
    });
  };

  remember(root);
  root.style.width = `${canonicalWidthPx}px`;
  root.style.maxWidth = 'none';
  root.style.overflow = 'visible';
  root.style.overflowX = 'visible';
  root.style.overflowY = 'visible';
  root.style.boxShadow = 'none';

  // Buka semua wrapper scroll horizontal & paksa chart lebar agar pas utuh
  const scrollNodes = Array.from(
    root.querySelectorAll<HTMLElement>(
      '.overflow-x-auto, .overflow-y-auto, [class*="min-w-["], table'
    )
  ).filter((el) => !isHiddenNoPrintAncestor(el, root));

  for (const node of scrollNodes) {
    remember(node);
    if (
      node.classList.contains('overflow-x-auto') ||
      node.classList.contains('overflow-y-auto')
    ) {
      node.style.overflow = 'visible';
      node.style.overflowX = 'visible';
      node.style.overflowY = 'visible';
    }
    const cls = node.className && typeof node.className === 'string' ? node.className : '';
    if (cls.includes('min-w-[')) {
      node.style.minWidth = '0px';
      node.style.width = '100%';
    }
    if (node.tagName === 'TABLE') {
      node.style.width = '100%';
    }
  }

  return saved;
}

function restoreElementStyles(saved: SavedInlineStyle[]) {
  for (let i = saved.length - 1; i >= 0; i--) {
    const s = saved[i];
    s.el.style.width = s.width;
    s.el.style.maxWidth = s.maxWidth;
    s.el.style.minWidth = s.minWidth;
    s.el.style.overflow = s.overflow;
    s.el.style.overflowX = s.overflowX;
    s.el.style.overflowY = s.overflowY;
    s.el.style.boxShadow = s.boxShadow;
    s.el.style.borderRadius = s.borderRadius;
    s.el.style.borderWidth = s.borderWidth;
  }
}

async function waitForLayoutSettle(delayMs = 140) {
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(resolve, delayMs);
      });
    });
  });
}

/**
 * Mengumpulkan daftar rentang vertikal (Y) dari blok-blok atomik di dalam elemen
 * agar pemotongan halaman PDF tidak pernah membelah grafik, kurva, tabel, atau blok tanda tangan.
 */
function collectAtomicIntervals(
  root: HTMLElement,
  scaleY: number
): { blocks: VerticalInterval[]; rowBounds: VerticalInterval[] } {
  const rootRect = root.getBoundingClientRect();
  if (rootRect.height <= 0) {
    return { blocks: [], rowBounds: [] };
  }

  const taggedAll = Array.from(
    root.querySelectorAll<HTMLElement>('[data-pdf-block], [data-pdf-keep-with-next]')
  ).filter((el) => !isHiddenNoPrintAncestor(el, root));

  const leafTagged = taggedAll.filter(
    (el) => !taggedAll.some((other) => other !== el && el.contains(other))
  );

  // Anak langsung yang tidak memuat atau berada di dalam elemen bertanda
  const directChildren = Array.from(root.children).filter(
    (ch): ch is HTMLElement =>
      ch instanceof HTMLElement &&
      !ch.classList.contains('no-print') &&
      !taggedAll.some((t) => ch.contains(t) || t.contains(ch))
  );

  const candidateNodes = [...leafTagged, ...directChildren];

  const rawBlocks: VerticalInterval[] = [];
  for (const node of candidateNodes) {
    const r = node.getBoundingClientRect();
    const h = r.height * scaleY;
    if (h < 8) continue;
    const top = Math.max(0, (r.top - rootRect.top) * scaleY);
    const bottom = Math.max(top, (r.bottom - rootRect.top) * scaleY);
    const isHeading =
      node.hasAttribute('data-pdf-keep-with-next') ||
      node.tagName === 'H2' ||
      node.tagName === 'H3' ||
      node.tagName === 'H4';
    rawBlocks.push({ top, bottom, keepWithNext: isHeading });
  }

  // Kumpulkan baris tabel sebagai titik potong cadangan bila satu tabel lebih tinggi dari 1 halaman penuh
  const rowNodes = Array.from(root.querySelectorAll<HTMLElement>('tr')).filter(
    (el) => !isHiddenNoPrintAncestor(el, root)
  );
  const rowBounds: VerticalInterval[] = [];
  for (const tr of rowNodes) {
    const r = tr.getBoundingClientRect();
    if (r.height < 6) continue;
    const top = Math.max(0, (r.top - rootRect.top) * scaleY);
    const bottom = Math.max(top, (r.bottom - rootRect.top) * scaleY);
    rowBounds.push({ top, bottom });
  }

  return {
    blocks: mergeIntervals(rawBlocks),
    rowBounds: mergeIntervals(rowBounds),
  };
}

/**
 * Menghitung titik potong vertikal (Y) yang aman agar tidak membelah blok,
 * tidak meninggalkan judul sendirian di dasar halaman, dan tidak memotong baris tabel.
 */
function computeSafePageSlices(
  totalHeightPx: number,
  maxSliceHeightPx: number,
  blocks: VerticalInterval[],
  rowBounds: VerticalInterval[]
): VerticalInterval[] {
  if (totalHeightPx <= 0 || maxSliceHeightPx <= 0) return [];
  const slices: VerticalInterval[] = [];
  const minProgressPx = Math.max(40, maxSliceHeightPx * 0.14);
  let cursorY = 0;

  while (cursorY < totalHeightPx - 4) {
    const targetEnd = cursorY + maxSliceHeightPx;
    if (targetEnd >= totalHeightPx) {
      if (totalHeightPx - cursorY >= 16) {
        slices.push({ top: cursorY, bottom: totalHeightPx });
      }
      break;
    }

    let safeEnd = targetEnd;

    // 1. Cek apakah targetEnd memotong di tengah suatu blok atomik
    const straddlingBlock = blocks.find(
      (b) => b.top < safeEnd - 2 && b.bottom > safeEnd + 2
    );

    if (straddlingBlock) {
      const blockHeight = straddlingBlock.bottom - straddlingBlock.top;
      if (straddlingBlock.top > cursorY + minProgressPx) {
        safeEnd = Math.floor(straddlingBlock.top);
      } else if (blockHeight > maxSliceHeightPx) {
        // Blok tunggal lebih tinggi dari 1 halaman (misal tabel sangat panjang):
        // potong rapi tepat di batas antar-baris (tr)
        const straddlingRow = rowBounds.find(
          (r) => r.top < safeEnd - 2 && r.bottom > safeEnd + 2
        );
        if (straddlingRow && straddlingRow.top > cursorY + minProgressPx) {
          safeEnd = Math.floor(straddlingRow.top);
        }
      }
    }

    // 2. Cegah judul bagian (orphan heading) tertinggal sendirian di dasar halaman
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      if (b.bottom <= safeEnd + 2 && b.top > cursorY + minProgressPx) {
        if (b.keepWithNext) {
          safeEnd = Math.floor(b.top);
        } else {
          break;
        }
      }
    }

    if (safeEnd <= cursorY + 24) {
      safeEnd = Math.min(totalHeightPx, targetEnd);
    }

    slices.push({ top: cursorY, bottom: safeEnd });
    cursorY = safeEnd;
  }

  return slices;
}

/**
 * Estimasi jumlah halaman PDF untuk pratinjau di UI (menggunakan rasio lebar standar cetak).
 */
export function estimatePageCountForElements(
  elements: HTMLElement[],
  paperWidthMm: number,
  paperHeightMm: number,
  orientation: 'portrait' | 'landscape',
  marginMm = 10,
  pagesPerSheet: PagesPerSheet = 1,
  forceFitEachElement = false
): number {
  const valid = elements.filter(Boolean);
  if (valid.length === 0) return 1;
  if (forceFitEachElement) return valid.length;

  const shortSide = Math.min(paperWidthMm, paperHeightMm);
  const longSide = Math.max(paperWidthMm, paperHeightMm);
  const pageW = orientation === 'landscape' ? longSide : shortSide;
  const pageH = orientation === 'landscape' ? shortSide : longSide;

  const { cols, rows } = getGridForNup(pagesPerSheet, orientation);
  const gapMm = pagesPerSheet > 1 ? 6 : 0;
  const effectiveMargin = pagesPerSheet > 1 ? Math.min(marginMm, 8) : marginMm;
  const slotW = Math.max(20, (pageW - effectiveMargin * 2 - gapMm * (cols - 1)) / cols);
  const slotH = Math.max(20, (pageH - effectiveMargin * 2 - gapMm * (rows - 1)) / rows);

  let totalPages = 0;
  for (const el of valid) {
    const width = Math.max(el.scrollWidth, el.offsetWidth);
    const height = Math.max(el.scrollHeight, el.offsetHeight);
    if (!width || !height) continue;

    const scaledHeightMm = (height * slotW) / width;
    if (scaledHeightMm <= slotH * 1.15) {
      totalPages += 1;
    } else {
      const sliceHeightPx = Math.max(120, (slotH / scaledHeightMm) * height);
      const { blocks, rowBounds } = collectAtomicIntervals(el, 1);
      const slices = computeSafePageSlices(height, sliceHeightPx, blocks, rowBounds);
      totalPages += Math.max(1, slices.length);
    }
  }
  return Math.max(1, totalPages);
}

export async function exportElementsToPdf({
  elements,
  fileName,
  paperWidthMm = 210,
  paperHeightMm = 297,
  orientation = 'portrait',
  marginMm = 10,
  pagesPerSheet = 1,
  forceFitEachElement = false,
}: ExportPdfOptions): Promise<ExportPdfResult> {
  const validElements = elements.filter((el): el is HTMLElement => Boolean(el));
  if (validElements.length === 0) {
    throw new Error('Tidak ada lembar dokumen yang siap diekspor ke PDF.');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Abaikan jika browser tidak mendukung FontFaceSet.ready
    }
  }

  const shortSide = Math.min(paperWidthMm, paperHeightMm);
  const longSide = Math.max(paperWidthMm, paperHeightMm);
  const canonicalWidthPx = getCanonicalWidthPx(orientation);

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [shortSide, longSide],
    compress: true,
  });

  const pdfPageWidthMm = pdf.internal.pageSize.getWidth();
  const pdfPageHeightMm = pdf.internal.pageSize.getHeight();
  const { cols, rows } = getGridForNup(pagesPerSheet, orientation);
  const gapMm = pagesPerSheet > 1 ? 6 : 0;
  const effectiveMarginMm = pagesPerSheet > 1 ? Math.min(marginMm, 8) : marginMm;

  const slotWidthMm = Math.max(
    20,
    (pdfPageWidthMm - effectiveMarginMm * 2 - gapMm * (cols - 1)) / cols
  );
  const slotHeightMm = Math.max(
    20,
    (pdfPageHeightMm - effectiveMarginMm * 2 - gapMm * (rows - 1)) / rows
  );

  const virtualPages: HTMLCanvasElement[] = [];

  for (const el of validElements) {
    const savedStyles = prepareElementForCapture(el, canonicalWidthPx);

    try {
      // Tunggu layout & grafik Recharts menyesuaikan lebar standar cetak
      await waitForLayoutSettle(160);

      const captureWidth = Math.max(el.scrollWidth, el.offsetWidth, canonicalWidthPx);
      const captureHeight = Math.max(el.scrollHeight, el.offsetHeight);
      if (!captureWidth || !captureHeight) continue;

      const elRect = el.getBoundingClientRect();
      const domHeightForScale = elRect.height > 0 ? elRect.height : captureHeight;

      // Ukur batas blok tepat pada lebar cetak standar sebelum toCanvas
      const domIntervals = forceFitEachElement
        ? null
        : collectAtomicIntervals(el, 1);

      const canvas = await toCanvas(el, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        skipFonts: true,
        cacheBust: false,
        width: captureWidth,
        height: captureHeight,
        style: {
          boxShadow: 'none',
          margin: '0',
          overflow: 'visible',
        },
        filter: (node) => {
          if (node instanceof HTMLElement) {
            return shouldIncludePrintNode(node);
          }
          return true;
        },
      });

      const cw = canvas.width;
      const ch = canvas.height;
      if (!cw || !ch) continue;

      const scaledHeightAtSlotWidthMm = (ch * slotWidthMm) / cw;

      // Mode tetap (1/2/3 Lembar) ATAU bila isi muat 1 slot (<= 115% tinggi slot):
      // pastikan 1 lembar pas utuh proporsional (fit-to-page), nol terbelah!
      if (forceFitEachElement || scaledHeightAtSlotWidthMm <= slotHeightMm * 1.15) {
        virtualPages.push(canvas);
      } else {
        const scaleY = ch / domHeightForScale;
        const blocks: VerticalInterval[] = (domIntervals?.blocks || []).map((b) => ({
          top: b.top * scaleY,
          bottom: b.bottom * scaleY,
          keepWithNext: b.keepWithNext,
        }));
        const rowBounds: VerticalInterval[] = (domIntervals?.rowBounds || []).map((r) => ({
          top: r.top * scaleY,
          bottom: r.bottom * scaleY,
        }));
        const maxSliceHeightPx = Math.max(
          200,
          Math.floor((slotHeightMm / scaledHeightAtSlotWidthMm) * ch)
        );

        const slices = computeSafePageSlices(ch, maxSliceHeightPx, blocks, rowBounds);

        for (const slice of slices) {
          const sliceH = Math.max(1, Math.round(slice.bottom - slice.top));
          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = cw;
          sliceCanvas.height = sliceH;

          const ctx = sliceCanvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, cw, sliceH);
            ctx.drawImage(canvas, 0, Math.round(slice.top), cw, sliceH, 0, 0, cw, sliceH);
          }
          virtualPages.push(sliceCanvas);
        }
      }
    } finally {
      restoreElementStyles(savedStyles);
    }
  }

  if (virtualPages.length === 0) {
    throw new Error('Gagal merender konten halaman ke dalam PDF.');
  }

  // Susun halaman virtual ke lembar kertas fisik (1, 2, atau 4 halaman per kertas)
  let physicalSheetCount = 0;

  for (let i = 0; i < virtualPages.length; i += pagesPerSheet) {
    if (physicalSheetCount > 0) {
      pdf.addPage([shortSide, longSide], orientation);
    }
    physicalSheetCount += 1;

    if (pagesPerSheet > 1) {
      pdf.setDrawColor(195, 204, 214);
      pdf.setLineWidth(0.25);
      pdf.setLineDashPattern([2, 2], 0);
      if (cols === 2) {
        const midX = effectiveMarginMm + slotWidthMm + gapMm / 2;
        pdf.line(midX, effectiveMarginMm, midX, pdfPageHeightMm - effectiveMarginMm);
      }
      if (rows === 2) {
        const midY = effectiveMarginMm + slotHeightMm + gapMm / 2;
        pdf.line(effectiveMarginMm, midY, pdfPageWidthMm - effectiveMarginMm, midY);
      }
      pdf.setLineDashPattern([], 0);
    }

    const batch = virtualPages.slice(i, i + pagesPerSheet);
    batch.forEach((canvas, slotIdx) => {
      const col = slotIdx % cols;
      const row = Math.floor(slotIdx / cols);
      const cellX = effectiveMarginMm + col * (slotWidthMm + gapMm);
      const cellY = effectiveMarginMm + row * (slotHeightMm + gapMm);

      const innerPadMm = pagesPerSheet > 1 ? 2 : 0;
      const availW = Math.max(10, slotWidthMm - innerPadMm * 2);
      const availH = Math.max(10, slotHeightMm - innerPadMm * 2);

      const cw = canvas.width;
      const ch = canvas.height;
      const scaleFactor = Math.min(availW / cw, availH / ch);

      const drawW = cw * scaleFactor;
      const drawH = ch * scaleFactor;
      const offsetX = cellX + innerPadMm + (availW - drawW) / 2;
      const offsetY = cellY + innerPadMm;

      if (pagesPerSheet > 1) {
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.2);
        pdf.rect(cellX, cellY, slotWidthMm, slotHeightMm);
      }

      const imgData = canvas.toDataURL('image/png', 1.0);
      pdf.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
    });
  }

  const safeName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const pdfBlob = pdf.output('blob');
  triggerBlobDownload(pdfBlob, safeName);

  return {
    pageCount: virtualPages.length,
    physicalSheetCount,
    fileName: safeName,
  };
}
