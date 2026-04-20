import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { PdfDocumentState } from '../types/pdf-editor';

/**
 * Re-applies the visual DOM state overlays back into the physical PDF using pdf-lib
 * This bridges the "Canvas-DOM Overlay" back to standard PDF structures.
 */
export async function exportModifiedPdf(state: PdfDocumentState): Promise<Blob> {
  if (!state.file) throw new Error("No PDF loaded");

  const existingPdfBytes = await state.file.arrayBuffer();
  const uint8Array = new Uint8Array(existingPdfBytes);
  
  // Load a PDFDocument from the existing PDF bytes
  const pdfDoc = await PDFDocument.load(uint8Array);
  const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const helveticaOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const helveticaBoldOblique = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);

  for (const pageIndexStr of Object.keys(state.pages)) {
    const pageIndex = parseInt(pageIndexStr, 10);
    const pageChanges = state.pages[pageIndex]?.nodes || [];
    const pdfPage = pdfDoc.getPages()[pageIndex - 1]; // 0-indexed in pdf-lib

    if (!pdfPage) continue;

    const { height: pageHeight, width: pageWidth } = pdfPage.getSize();

    for (let i = 0; i < pageChanges.length; i++) {
        const node = pageChanges[i];
      if (node.type === 'text' && node.content !== node.originalContent) {
        // Here we only draw if the user has modified it.
        // We use the original unscaled coordinates from `node.originalBox` to overlay exactly
        // where it appeared in the raw PDF.
        const pdfX = node.originalBox?.x || 0;
        
        // originalBox y is from bottom up in PDF natively.
        const pdfY = node.originalBox?.y || 0;

        // Draw a white rectangle over the original text to act as a "whiteout" or eraser
        const widthOriginal = node.originalBox?.width || 50;
        const heightOriginal = node.originalBox?.height || 12;

        const bg = node.backgroundColor || (node.originalContent !== undefined ? 'white' : 'transparent');
        if (bg !== 'transparent') {
          let r = 1, g = 1, b = 1;
          if (bg === 'black') { r = 0; g = 0; b = 0; }
          else if (bg === 'white') { r = 1; g = 1; b = 1; }
          else if (bg.startsWith('#') && bg.length === 7) { 
            r = parseInt(bg.slice(1, 3), 16) / 255;
            g = parseInt(bg.slice(3, 5), 16) / 255;
            b = parseInt(bg.slice(5, 7), 16) / 255;
          }

          pdfPage.drawRectangle({
            x: pdfX,
            y: pdfY,
            width: widthOriginal + 10, // Add padding to fully obscure
            height: heightOriginal + 4,
            color: rgb(r, g, b),
          });
        }

        const scale = state.pages[pageIndex]?.baseScale || 1.5;
        // Calculate scaled font size based on original coordinates matrix
        const scaledFontSize = node.fontSize ? (node.fontSize / scale) : 12;

        let activeFont = helveticaFont;
        if (node.isBold && node.isItalic) activeFont = helveticaBoldOblique;
        else if (node.isBold) activeFont = helveticaBold;
        else if (node.isItalic) activeFont = helveticaOblique;

        // Draw the new text exactly where the old text was
        pdfPage.drawText(node.content as string, {
          x: pdfX,
          y: pdfY, // + some baseline padding if required, often pdf-lib aligns slightly differently
          size: scaledFontSize,
          font: activeFont,
          color: rgb(0, 0, 0),
        });
      } else if (node.type === 'image' && node.content) {
        try {
          let embeddedImage;
          const contentStr = node.content as string;
          if (contentStr.startsWith('data:image/jpeg') || contentStr.startsWith('data:image/jpg')) {
            embeddedImage = await pdfDoc.embedJpg(contentStr);
          } else if (contentStr.startsWith('data:image/png')) {
            embeddedImage = await pdfDoc.embedPng(contentStr);
          } else {
             // Fallback to try embedPng if base64 signature isn't strict
             embeddedImage = await pdfDoc.embedPng(contentStr);
          }

          // pdf-lib coordinates are bottom-left native. 
          // If the box y was measured from top-left in the DOM, we'd need to invert: pageHeight - y - height
          // Since the Canvas Overlay maps y from the bottom up (if it used standard PDF coords), we use node.box
          // Let's rely on standard scaled conversion representing the UI visually.
          const scale = state.pages[pageIndex]?.baseScale || 1.5;
          const w = node.box.width / scale;
          const h = node.box.height / scale;
          const x = node.box.x / scale;
          const y = pageHeight - (node.box.y / scale) - h; // Inverting Y-axis from DOM to PDF

          pdfPage.drawImage(embeddedImage, {
            x: x,
            y: y,
            width: w,
            height: h,
          });
        } catch (e) {
          console.error("Failed to embed image:", e);
        }
      } else if (node.type === 'drawing' && node.points && node.points.length > 1) {
        // Render SVG Path into PDF
        const scale = state.pages[pageIndex]?.baseScale || 1.5;
        const colorStr = node.color || '#000000';
        const r = parseInt(colorStr.slice(1, 3), 16) / 255;
        const g = parseInt(colorStr.slice(3, 5), 16) / 255;
        const b = parseInt(colorStr.slice(5, 7), 16) / 255;

        // pdf-lib supports drawing SVG paths directly!
        const d = `M ${node.points.map(p => `${p.x / scale},${pageHeight - (p.y / scale)}`).join(' L ')}`;
        pdfPage.drawSvgPath(d, {
          borderColor: rgb(r, g, b),
          borderWidth: (node.strokeWidth || 3) / scale,
        });
      }
    }
  }

  // Serialize the PDFDocument to bytes (a Uint8Array)
  const pdfBytes = await pdfDoc.save();
  // Pass the raw Uint8Array directly. Casting to 'any' bypasses the TS strictly typed ArrayBuffer mismatch
  return new Blob([pdfBytes as any], { type: 'application/pdf' });
}
