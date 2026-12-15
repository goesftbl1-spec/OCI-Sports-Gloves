import { Order } from '../types';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawDeterministicBars(
  ctx: CanvasRenderingContext2D,
  seedText: string,
  x: number,
  y: number,
  width: number,
  height: number
) {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  let cursor = x;
  const endX = x + width;
  ctx.fillStyle = '#000000';

  ctx.fillRect(cursor, y, 8, height);
  cursor += 16;
  ctx.fillRect(cursor, y, 8, height);
  cursor += 20;

  let step = 0;
  while (cursor < endX - 44) {
    hash ^= (hash << 13) | (step * 7);
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const val = Math.abs(hash);
    const barW = [4, 8, 12, 16][val % 4];
    const gapW = [6, 10, 14][Math.floor(val / 7) % 3];
    if (cursor + barW <= endX - 40) {
      ctx.fillRect(cursor, y, barW, height);
    }
    cursor += barW + gapW;
    step++;
  }

  ctx.fillRect(endX - 28, y, 8, height);
  ctx.fillRect(endX - 12, y, 8, height);
}

const SANS_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

interface BlockLayoutItem {
  type: 'text' | 'box' | 'rule';
  lines?: string[];
  font?: string;
  color?: string;
  lineHeight?: number;
  spaceAfter?: number;
  boxText?: string;
  boxWidth?: number;
  boxHeight?: number;
}

export async function downloadShippingLabel(order: Order): Promise<void> {
  const width = 1200;
  const height = 1800;
  const pad = 52;
  const innerWidth = width - pad * 2;
  const headerBottom = 152;
  const footerTop = 1560;
  const contentStartY = headerBottom + 36;
  const maxContentY = footerTop - 28;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas for shipping label.');
  }

  // White background for clean thermal / paper printing
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Outer label border
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // 1. Clean Top Header Bar
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, 24, width - 48, headerBottom - 24);

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  ctx.font = `900 60px ${SANS_FONT}`;
  ctx.fillText('SHIP TO', pad, 56);

  const placedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IE');

  ctx.textAlign = 'right';
  ctx.font = `800 38px ${SANS_FONT}`;
  ctx.fillText(placedDate, width - pad, 68);
  ctx.textAlign = 'left';

  // 2. Prepare Recipient / Delivery Address Data
  const sd = order.shippingDetails;
  const fullName = sd?.fullName || order.customerName || 'Valued Customer';
  const addr1 = sd?.addressLine1 || '';
  const addr2 = sd?.addressLine2 || '';
  const city = sd?.city || '';
  const rawCounty = (sd?.county || '').trim();
  const country = (sd?.country || 'Ireland').trim();
  const countyFormatted = rawCounty
    ? country.toLowerCase() === 'ireland' && !/^co\.?\s/i.test(rawCounty)
      ? `Co. ${rawCounty}`
      : rawCounty
    : '';
  const cityCountyLine = [city, countyFormatted].filter(Boolean).join(', ');
  const eircode = (sd?.eircodePostcode || '').trim().toUpperCase();
  const phone = (sd?.phone || '').trim();
  const deliveryNote = (order.notes || sd?.deliveryNote || '').trim();

  // Build scaled layout and pick the largest scale that fits comfortably above the barcode
  const buildLayout = (scale: number): { items: BlockLayoutItem[]; totalHeight: number } => {
    const items: BlockLayoutItem[] = [];
    let totalHeight = 0;

    const addTextBlock = (
      text: string,
      weight: number,
      baseSize: number,
      fontFamily: string,
      color: string,
      lineRatio: number,
      spaceAfter: number
    ) => {
      if (!text) return;
      const size = Math.round(baseSize * scale);
      const font = `${weight} ${size}px ${fontFamily}`;
      ctx.font = font;
      const lines = wrapLines(ctx, text, innerWidth);
      if (lines.length === 0) return;
      const lineHeight = Math.round(size * lineRatio);
      const gap = Math.round(spaceAfter * scale);
      items.push({ type: 'text', lines, font, color, lineHeight, spaceAfter: gap });
      totalHeight += lines.length * lineHeight + gap;
    };

    // Recipient Name (Extra Large)
    addTextBlock(fullName, 900, 90, SANS_FONT, '#000000', 1.15, 22);

    // Address Line 1
    addTextBlock(addr1, 800, 72, SANS_FONT, '#000000', 1.18, 12);

    // Address Line 2
    addTextBlock(addr2, 700, 66, SANS_FONT, '#000000', 1.18, 12);

    // City & County
    addTextBlock(cityCountyLine, 800, 72, SANS_FONT, '#000000', 1.18, 28);

    // Prominent Eircode / Postcode Box
    if (eircode) {
      const eirSize = Math.round(92 * scale);
      const font = `900 ${eirSize}px ${MONO_FONT}`;
      ctx.font = font;
      const padX = Math.round(44 * scale);
      const boxWidth = Math.min(innerWidth, Math.max(Math.round(440 * scale), ctx.measureText(eircode).width + padX * 2));
      const boxHeight = Math.round(eirSize * 1.45);
      const gap = Math.round(32 * scale);
      items.push({
        type: 'box',
        boxText: eircode,
        font,
        color: '#000000',
        boxWidth,
        boxHeight,
        spaceAfter: gap,
      });
      totalHeight += boxHeight + gap;
    }

    // Country
    addTextBlock(country.toUpperCase(), 900, 66, SANS_FONT, '#000000', 1.18, 20);

    // Phone Number
    if (phone) {
      addTextBlock(`TEL: ${phone}`, 800, 52, MONO_FONT, '#111827', 1.2, 22);
    }

    // Optional Delivery Note
    if (deliveryNote) {
      const ruleGap = Math.round(22 * scale);
      items.push({ type: 'rule', spaceAfter: ruleGap });
      totalHeight += 4 + ruleGap;
      addTextBlock(`NOTE: ${deliveryNote}`, 700, 44, SANS_FONT, '#1F2937', 1.22, 10);
    }

    return { items, totalHeight };
  };

  const availableHeight = maxContentY - contentStartY;
  let chosenLayout = buildLayout(1);
  for (const s of [1, 0.92, 0.85, 0.78, 0.72, 0.65]) {
    const attempt = buildLayout(s);
    chosenLayout = attempt;
    if (attempt.totalHeight <= availableHeight) {
      break;
    }
  }

  // Draw the address layout blocks
  let y = contentStartY;
  for (const item of chosenLayout.items) {
    if (item.type === 'text' && item.lines && item.font && item.lineHeight) {
      ctx.fillStyle = item.color || '#000000';
      ctx.font = item.font;
      for (const line of item.lines) {
        if (y + item.lineHeight <= maxContentY) {
          ctx.fillText(line, pad, y);
        }
        y += item.lineHeight;
      }
      y += item.spaceAfter || 0;
    } else if (item.type === 'box' && item.boxText && item.font && item.boxWidth && item.boxHeight) {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 7;
      ctx.strokeRect(pad, y, item.boxWidth, item.boxHeight);
      ctx.fillStyle = item.color || '#000000';
      ctx.font = item.font;
      ctx.textBaseline = 'middle';
      ctx.fillText(item.boxText, pad + Math.round((item.boxWidth - ctx.measureText(item.boxText).width) / 2), y + item.boxHeight / 2 + 2);
      ctx.textBaseline = 'top';
      y += item.boxHeight + (item.spaceAfter || 0);
    } else if (item.type === 'rule') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(pad, y, innerWidth, 4);
      y += 4 + (item.spaceAfter || 0);
    }
  }

  // 3. Bottom Barcode Footer
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, footerTop, width - 48, 5);

  const barSeed = order.trackingNumber || order.orderId || 'PARCEL-LABEL';
  drawDeterministicBars(ctx, barSeed, 140, footerTop + 26, width - 280, 108);

  ctx.fillStyle = '#000000';
  ctx.font = `900 38px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  const footerCode = order.trackingNumber
    ? `TRACKING: ${order.trackingNumber}`
    : `REF: #${String(order.orderId || '').replace(/^OCI-/i, '')}`;
  ctx.fillText(footerCode, width / 2, footerTop + 150);
  ctx.textAlign = 'left';

  const safeOrderId = String(order.orderId || 'parcel')
    .replace(/^OCI-/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `Shipping-Label-${safeOrderId}.png`;

  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        resolve();
        return;
      }
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      resolve();
    }, 'image/png');
  });
}
