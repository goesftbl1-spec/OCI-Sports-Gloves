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

export async function downloadShippingLabel(order: Order): Promise<void> {
  const width = 1200;
  const height = 1800;
  const pad = 64;
  const innerWidth = width - pad * 2;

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

  // 1. Clean Top Header Bar (no store branding or warehouse info)
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, 24, width - 48, 120);

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  ctx.font = '900 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('SHIP TO', pad, 58);

  const placedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IE');

  ctx.textAlign = 'right';
  ctx.font = '700 28px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(placedDate, width - pad, 66);
  ctx.textAlign = 'left';

  // 2. Recipient / Delivery Address Block
  let y = 210;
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

  // Customer Full Name
  ctx.fillStyle = '#000000';
  ctx.font = '900 60px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  for (const line of wrapLines(ctx, fullName, innerWidth)) {
    ctx.fillText(line, pad, y);
    y += 74;
  }

  y += 22;

  // Address Line 1
  if (addr1) {
    ctx.font = '700 48px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const line of wrapLines(ctx, addr1, innerWidth)) {
      ctx.fillText(line, pad, y);
      y += 62;
    }
  }

  // Address Line 2
  if (addr2) {
    ctx.font = '600 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const line of wrapLines(ctx, addr2, innerWidth)) {
      ctx.fillText(line, pad, y);
      y += 58;
    }
  }

  // Town / City & County
  if (cityCountyLine) {
    ctx.font = '700 48px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const line of wrapLines(ctx, cityCountyLine, innerWidth)) {
      ctx.fillText(line, pad, y);
      y += 64;
    }
  }

  y += 28;

  // Prominent Eircode / Postcode Box
  if (eircode) {
    ctx.font = '900 62px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    const eirWidth = Math.min(innerWidth, Math.max(380, ctx.measureText(eircode).width + 72));
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 6;
    ctx.strokeRect(pad, y, eirWidth, 102);
    ctx.fillStyle = '#000000';
    ctx.fillText(eircode, pad + 36, y + 20);
    y += 134;
  }

  // Country
  ctx.fillStyle = '#000000';
  ctx.font = '900 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(country.toUpperCase(), pad, y);
  y += 68;

  // Phone number for courier
  if (phone) {
    ctx.fillStyle = '#1F2937';
    ctx.font = '700 34px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillText(`TEL: ${phone}`, pad, y);
    y += 56;
  }

  // Optional delivery instructions (no item contents)
  const deliveryNote = (order.notes || sd?.deliveryNote || '').trim();
  if (deliveryNote) {
    y += 28;
    ctx.fillStyle = '#000000';
    ctx.fillRect(pad, y, innerWidth, 3);
    y += 24;
    ctx.fillStyle = '#374151';
    ctx.font = '700 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const wrapped of wrapLines(ctx, `DELIVERY NOTE: ${deliveryNote}`, innerWidth).slice(0, 3)) {
      if (y < 1460) {
        ctx.fillText(wrapped, pad, y);
        y += 36;
      }
    }
  }

  // 3. Bottom Barcode Footer
  const footerTop = 1520;
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, footerTop, width - 48, 5);

  const barSeed = order.trackingNumber || order.orderId || 'PARCEL-LABEL';
  drawDeterministicBars(ctx, barSeed, 140, footerTop + 36, width - 280, 130);

  ctx.fillStyle = '#000000';
  ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  const footerCode = order.trackingNumber
    ? `TRACKING: ${order.trackingNumber}`
    : `REF: #${String(order.orderId || '').replace(/^OCI-/i, '')}`;
  ctx.fillText(footerCode, width / 2, footerTop + 188);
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
