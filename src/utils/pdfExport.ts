import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';

export interface ExportPdfOptions {
  elements: HTMLElement[];
  fileName: string;
  paperWidthMm?: number;
  paperHeightMm?: number;
  orientation?: 'portrait' | 'landscape';
  marginMm?: number;
}

export interface ExportPdfResult {
  pageCount: number;
  fileName: string;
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

export async function exportElementsToPdf({
  elements,
  fileName,
  paperWidthMm = 210,
  paperHeightMm = 297,
  orientation = 'portrait',
  marginMm = 10,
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

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [shortSide, longSide],
    compress: true,
  });

  const pdfPageWidthMm = pdf.internal.pageSize.getWidth();
  const pdfPageHeightMm = pdf.internal.pageSize.getHeight();
  const usableWidthMm = Math.max(20, pdfPageWidthMm - marginMm * 2);
  const usableHeightMm = Math.max(20, pdfPageHeightMm - marginMm * 2);

  let totalPdfPages = 0;

  for (const el of validElements) {
    // Pastikan elemen berada di area terlihat & ukuran utuh saat dirender
    const captureWidth = Math.max(el.scrollWidth, el.offsetWidth);
    const captureHeight = Math.max(el.scrollHeight, el.offsetHeight);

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

    const scaledHeightAtFullWidthMm = (ch * usableWidthMm) / cw;

    // Jika lembar muat dalam 1 halaman (atau melampaui <= 15%), skalakan proporsional agar pas 1 lembar utuh
    if (scaledHeightAtFullWidthMm <= usableHeightMm * 1.15) {
      if (totalPdfPages > 0) {
        pdf.addPage([shortSide, longSide], orientation);
      }
      totalPdfPages += 1;

      const scaleFactor = Math.min(
        usableWidthMm / cw,
        usableHeightMm / ch
      );
      const drawW = cw * scaleFactor;
      const drawH = ch * scaleFactor;
      const offsetX = marginMm + (usableWidthMm - drawW) / 2;
      const offsetY = marginMm;

      const imgData = canvas.toDataURL('image/png', 1.0);
      pdf.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
    } else {
      // Konten sangat panjang (misal tabel rekap panjang): potong per halaman secara rapi
      const sliceHeightPx = Math.max(200, Math.floor((usableHeightMm / scaledHeightAtFullWidthMm) * ch));
      let renderedPx = 0;

      while (renderedPx < ch) {
        const currentSlicePx = Math.min(sliceHeightPx, ch - renderedPx);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = cw;
        sliceCanvas.height = currentSlicePx;

        const ctx = sliceCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cw, currentSlicePx);
          ctx.drawImage(
            canvas,
            0,
            renderedPx,
            cw,
            currentSlicePx,
            0,
            0,
            cw,
            currentSlicePx
          );
        }

        if (totalPdfPages > 0) {
          pdf.addPage([shortSide, longSide], orientation);
        }
        totalPdfPages += 1;

        const sliceDrawH = (currentSlicePx * usableWidthMm) / cw;
        const sliceData = sliceCanvas.toDataURL('image/png', 1.0);
        pdf.addImage(sliceData, 'PNG', marginMm, marginMm, usableWidthMm, sliceDrawH, undefined, 'FAST');

        renderedPx += currentSlicePx;
      }
    }
  }

  if (totalPdfPages === 0) {
    throw new Error('Gagal merender konten halaman ke dalam PDF.');
  }

  const safeName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const pdfBlob = pdf.output('blob');
  triggerBlobDownload(pdfBlob, safeName);

  return {
    pageCount: totalPdfPages,
    fileName: safeName,
  };
}
