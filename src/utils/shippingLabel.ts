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

  // Start guard bars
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

  // End guard bars
  ctx.fillRect(endX - 28, y, 8, height);
  ctx.fillRect(endX - 12, y, 8, height);
}

export async function downloadShippingLabel(order: Order): Promise<void> {
  const width = 1200;
  const height = 1800;
  const pad = 56;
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

  // 1. Header Banner
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, 24, width - 48, 170);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 56px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('OCI SPORTS', pad, 56);

  ctx.font = '600 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillStyle = '#E5E7EB';
  ctx.fillText('Official GAA Matchday Equipment', pad, 124);

  const carrierText = String(order.carrier || order.deliveryMethod || 'TRACKED PARCEL')
    .toUpperCase()
    .slice(0, 26);
  ctx.font = '800 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const carrierBadgeWidth = Math.min(460, Math.max(250, ctx.measureText(carrierText).width + 48));
  const badgeX = width - pad - carrierBadgeWidth;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(badgeX, 62, carrierBadgeWidth, 74);
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.fillText(carrierText, badgeX + carrierBadgeWidth / 2, 86);
  ctx.textAlign = 'left';

  // 2. Sender / Order Reference Row
  let y = 226;
  ctx.fillStyle = '#4B5563';
  ctx.font = '800 22px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('FROM (RETURN ADDRESS):', pad, y);

  ctx.textAlign = 'right';
  ctx.fillText(`ORDER #${order.orderId}`, width - pad, y);
  ctx.textAlign = 'left';

  y += 34;
  ctx.fillStyle = '#111827';
  ctx.font = '700 28px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('OCI Sports — Dublin Warehouse, Ireland', pad, y);

  y += 36;
  ctx.fillStyle = '#374151';
  ctx.font = '500 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('contactocisports@gmail.com', pad, y);

  const placedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IE');
  ctx.textAlign = 'right';
  ctx.fillText(`Date: ${placedDate}`, width - pad, y);
  ctx.textAlign = 'left';

  // Heavy divider line
  y += 52;
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, y, width - 48, 6);

  // 3. Recipient / Deliver To Section
  y += 38;
  ctx.fillStyle = '#000000';
  ctx.font = '900 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('SHIP TO:', pad, y);

  y += 50;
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
  ctx.font = '900 54px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  for (const line of wrapLines(ctx, fullName, innerWidth)) {
    ctx.fillText(line, pad, y);
    y += 66;
  }

  y += 10;

  // Address Line 1
  if (addr1) {
    ctx.font = '700 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const line of wrapLines(ctx, addr1, innerWidth)) {
      ctx.fillText(line, pad, y);
      y += 56;
    }
  }

  // Address Line 2
  if (addr2) {
    ctx.font = '600 40px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const line of wrapLines(ctx, addr2, innerWidth)) {
      ctx.fillText(line, pad, y);
      y += 52;
    }
  }

  // Town / City & County
  if (cityCountyLine) {
    ctx.font = '700 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const line of wrapLines(ctx, cityCountyLine, innerWidth)) {
      ctx.fillText(line, pad, y);
      y += 58;
    }
  }

  y += 18;

  // Prominent Eircode / Postcode Box
  if (eircode) {
    ctx.font = '900 56px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    const eirWidth = Math.min(innerWidth, Math.max(360, ctx.measureText(eircode).width + 64));
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 6;
    ctx.strokeRect(pad, y, eirWidth, 92);
    ctx.fillStyle = '#000000';
    ctx.fillText(eircode, pad + 32, y + 18);
    y += 116;
  }

  // Country
  ctx.fillStyle = '#000000';
  ctx.font = '900 40px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(country.toUpperCase(), pad, y);
  y += 58;

  // Phone number for courier
  if (phone) {
    ctx.fillStyle = '#1F2937';
    ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillText(`TEL: ${phone}`, pad, y);
    y += 48;
  }

  // 4. Packing & Contents Check Section (above barcode)
  const contentsTop = Math.max(y + 24, 1210);
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, contentsTop, width - 48, 5);

  let cy = contentsTop + 28;
  ctx.fillStyle = '#4B5563';
  ctx.font = '800 22px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('PARCEL CONTENTS (PACKING CHECK):', pad, cy);
  cy += 38;

  ctx.fillStyle = '#000000';
  ctx.font = '700 28px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const itemsList = Array.isArray(order.items) && order.items.length > 0
    ? order.items
    : [];

  for (const item of itemsList.slice(0, 4)) {
    const qty = item.quantity || 1;
    const name = item.product?.name || 'OCI Match Gloves';
    const size = item.selectedSize || 'Standard';
    const foil = item.personalization?.enabled
      ? ` [Foil: "${item.personalization.text}"]`
      : '';
    const lineText = `• ${qty}x ${name} — SIZE ${size}${foil}`;
    for (const wrapped of wrapLines(ctx, lineText, innerWidth)) {
      if (cy < 1475) {
        ctx.fillText(wrapped, pad, cy);
        cy += 36;
      }
    }
  }

  const deliveryNote = (order.notes || sd?.deliveryNote || '').trim();
  if (deliveryNote && cy < 1465) {
    cy += 6;
    ctx.fillStyle = '#374151';
    ctx.font = '600 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (const wrapped of wrapLines(ctx, `NOTE: ${deliveryNote}`, innerWidth).slice(0, 2)) {
      if (cy < 1485) {
        ctx.fillText(wrapped, pad, cy);
        cy += 32;
      }
    }
  }

  // 5. Bottom Barcode & Tracking Footer
  const footerTop = 1520;
  ctx.fillStyle = '#000000';
  ctx.fillRect(24, footerTop, width - 48, 5);

  const barSeed = order.trackingNumber || order.orderId || 'OCI-ORDER';
  drawDeterministicBars(ctx, barSeed, 140, footerTop + 34, width - 280, 130);

  ctx.fillStyle = '#000000';
  ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  const footerCode = order.trackingNumber
    ? `TRACKING: ${order.trackingNumber}  •  ORDER #${order.orderId}`
    : `ORDER #${order.orderId}`;
  ctx.fillText(footerCode, width / 2, footerTop + 186);
  ctx.textAlign = 'left';

  const safeOrderId = String(order.orderId || 'order').replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `OCI-Shipping-Label-${safeOrderId}.png`;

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
