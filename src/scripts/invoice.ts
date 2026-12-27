export interface InvoiceServiceItem {
  name: string;
  amount?: number | null;
}

export interface InvoiceData {
  invoiceNo: string;
  bookingDate: string; // YYYY-MM-DD
  serviceDate: string; // YYYY-MM-DD
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  services: InvoiceServiceItem[];
  subtotal: number | null;
  discount: number;
  discountLabel?: string;
  total: number | null;
}

function fmtDate(s: string): string {
  if (!s) return '';
  const p = s.slice(0, 10).split('-');
  if (p.length !== 3) return s;
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const mIdx = parseInt(p[1], 10) - 1;
  if (mIdx < 0 || mIdx > 11) return s;
  return `${parseInt(p[2], 10)} ${months[mIdx]} ${p[0]}`;
}

function money(n: number): string {
  return '৳' + Math.round(n).toLocaleString('en-IN');
}

function amountInWords(num: number): string {
  let n = Math.round(num);
  if (n <= 0) return 'Zero taka only.';
  const o = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const t = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) =>
    x < 20 ? o[x] : t[Math.floor(x / 10)] + (x % 10 ? ' ' + o[x % 10].toLowerCase() : '');
  const three = (x: number) =>
    (x >= 100 ? o[Math.floor(x / 100)].toLowerCase() + ' hundred' + (x % 100 ? ' ' : '') : '') +
    (x % 100 ? two(x % 100).toLowerCase() : '');

  const parts: string[] = [];
  if (n >= 10_000_000) {
    parts.push(three(Math.floor(n / 10_000_000)) + ' crore');
    n %= 10_000_000;
  }
  if (n >= 100_000) {
    parts.push(three(Math.floor(n / 100_000)) + ' lakh');
    n %= 100_000;
  }
  if (n >= 1_000) {
    parts.push(three(Math.floor(n / 1_000)) + ' thousand');
    n %= 1_000;
  }
  if (n > 0) parts.push(three(n));
  const s = parts.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1) + ' taka only.';
}

function drawWordmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  align: CanvasTextAlign = 'left',
  greenColor = '#00555a',
  orangeColor = '#ef533d',
): number {
  ctx.save();
  ctx.font = `700 ${size}px "Figtree Variable", Arial, sans-serif`;
  ctx.textAlign = 'left';
  const gw = ctx.measureText('Green').width;
  const cw = ctx.measureText('Clean').width;
  const total = gw + cw;
  const startX = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  ctx.fillStyle = greenColor;
  ctx.fillText('Green', startX, y);
  ctx.fillStyle = orangeColor;
  ctx.fillText('Clean', startX + gw, y);
  ctx.restore();
  return total;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  tx: number,
  ty: number,
  maxw: number,
  lh: number,
): number {
  const words = (text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let y = ty;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxw && line) {
      ctx.fillText(line, tx, y);
      y += lh;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, tx, y);
    y += lh;
  }
  return y - lh;
}

function canvasToPdfBlob(canvas: HTMLCanvasElement): Blob {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;

  const push = (u8: Uint8Array) => {
    parts.push(u8);
    len += u8.length;
  };
  const obj = (n: number, body: string | Uint8Array) => {
    offsets[n] = len;
    push(enc.encode(`${n} 0 obj\n`));
    push(typeof body === 'string' ? enc.encode(body) : body);
    push(enc.encode('\nendobj\n'));
  };

  push(enc.encode('%PDF-1.4\n'));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(
    3,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
  );
  offsets[4] = len;
  push(
    enc.encode(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`,
    ),
  );
  push(bytes);
  push(enc.encode('\nendstream\nendobj\n'));
  const content = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

  const xref = len;
  let xrefStr = 'xref\n0 6\n0000000000 65535 f \n';
  for (let n = 1; n <= 5; n++) {
    xrefStr += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  }
  push(enc.encode(`${xrefStr}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

export async function downloadInvoicePdf(data: InvoiceData): Promise<void> {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading failures
    }
  }

  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  const L = 90;
  const R = W - 90;

  // Watermark (matching website GreenClean wordmark)
  ctx.save();
  ctx.translate(W / 2, H * 0.46);
  ctx.rotate(-Math.PI / 6);
  drawWordmark(ctx, 0, 60, 180, 'center', 'rgba(0,85,90,0.065)', 'rgba(247,134,43,0.065)');
  ctx.restore();

  // Brand wordmark header (replaces default logo image, matches website top bar)
  drawWordmark(ctx, L, 122, 62, 'left');

  ctx.textAlign = 'left';
  ctx.font = '23px Georgia, serif';
  ctx.fillStyle = '#43534a';
  ctx.fillText('House Cleaning & Pest Control, Dhaka', L, 158);

  // Contact info
  ctx.textAlign = 'right';
  ctx.font = '22px Georgia, serif';
  ctx.fillStyle = '#222222';
  ctx.fillText('WhatsApp: 01577-464706', R, 92);
  ctx.fillText('greencleanbd.com', R, 124);
  ctx.fillText('256/1, Shah Ali Bag, Mirpur 1, Dhaka 1216', R, 156);

  // Orange accent divider
  ctx.fillStyle = '#ef533d';
  ctx.fillRect(L, 196, R - L, 3);

  // Invoice title + meta
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0e1a14';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText('INVOICE', L, 262);

  ctx.textAlign = 'right';
  const drawMeta = (label: string, val: string, my: number) => {
    ctx.font = '700 23px Georgia, serif';
    const w = ctx.measureText(val).width;
    ctx.fillStyle = '#0a7a5c';
    ctx.fillText(val, R, my);
    ctx.font = '23px Georgia, serif';
    ctx.fillStyle = '#0e1a14';
    ctx.fillText(label, R - w - 10, my);
  };
  drawMeta('Invoice No:', data.invoiceNo, 238);
  drawMeta('Date:', fmtDate(data.bookingDate), 276);
  drawMeta('Service Date:', fmtDate(data.serviceDate), 314);

  // Customer info
  let y = 392;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0e1a14';
  ctx.font = '700 29px Georgia, serif';
  ctx.fillText(data.customerName || 'Customer', L, y);
  y += 42;
  ctx.font = '25px Georgia, serif';
  if (data.customerPhone) {
    ctx.fillText(`Phone: ${data.customerPhone}`, L, y);
    y += 40;
  }
  if (data.customerAddress) {
    const ny = wrapText(ctx, data.customerAddress, L, y, R - L, 34);
    y = ny + 34;
  } else {
    y += 20;
  }

  // Serial numbered service table (1, 2, 3...)
  ctx.fillStyle = '#00cc99';
  ctx.fillRect(L, y, R - L, 52);
  ctx.fillStyle = '#0e1a14';
  ctx.font = '700 23px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('#', L + 22, y + 35);
  ctx.fillText('Service', L + 80, y + 35);
  y += 52;

  ctx.font = '25px Georgia, serif';
  const rows = data.services.length > 0 ? data.services : [{ name: 'Cleaning Service' }];
  rows.forEach((svc, idx) => {
    const startY = y;
    const ny = wrapText(ctx, svc.name, L + 80, y + 48, R - L - 110, 34);
    const rh = Math.max(72, ny - startY + 30);
    ctx.strokeStyle = '#d7e2dc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(L, startY + rh);
    ctx.lineTo(R, startY + rh);
    ctx.stroke();
    ctx.fillStyle = '#0a7a5c';
    ctx.textAlign = 'left';
    ctx.fillText(String(idx + 1), L + 22, startY + 48);
    ctx.fillStyle = '#0e1a14';
    y = startY + rh;
  });

  // Totals section
  y += 44;
  const tx = R - 520;
  const hasPrice = typeof data.total === 'number' && data.total > 0;

  if (hasPrice && data.total !== null) {
    const sub = data.subtotal !== null ? data.subtotal : data.total + (data.discount || 0);
    ctx.font = '25px Georgia, serif';
    ctx.fillStyle = '#0e1a14';
    ctx.textAlign = 'left';
    ctx.fillText('Subtotal', tx, y);
    ctx.textAlign = 'right';
    ctx.fillText(money(sub), R, y);
    y += 44;

    if (data.discount > 0) {
      ctx.fillStyle = '#ef533d';
      ctx.textAlign = 'left';
      ctx.fillText(`Discount${data.discountLabel ? ` (${data.discountLabel})` : ''}`, tx, y);
      ctx.textAlign = 'right';
      ctx.fillText(`−${money(data.discount)}`, R, y);
      y += 28;
    }

    ctx.strokeStyle = '#0e1a14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, y);
    ctx.lineTo(R, y);
    ctx.stroke();
    y += 52;

    ctx.fillStyle = '#0e1a14';
    ctx.font = '700 31px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Total', tx, y);
    ctx.textAlign = 'right';
    ctx.fillText(money(data.total), R, y);
    y += 50;

    ctx.fillStyle = '#ef533d';
    ctx.font = '700 25px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Due', tx, y);
    ctx.textAlign = 'right';
    ctx.fillText(money(data.total), R, y);
    y += 86;

    ctx.fillStyle = '#0e1a14';
    ctx.font = '25px Georgia, serif';
    ctx.textAlign = 'left';
    y = wrapText(ctx, `Amount in words: ${amountInWords(data.total)}`, L, y, R - L, 34) + 46;
  } else {
    ctx.fillStyle = '#ef533d';
    ctx.font = '700 26px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText('Price to be confirmed on call', R, y + 10);
    y += 76;
  }

  // Note banner
  ctx.fillStyle = '#fff6f1';
  ctx.fillRect(L, y, R - L, 64);
  ctx.fillStyle = '#ef533d';
  ctx.fillRect(L, y, 6, 64);
  ctx.fillStyle = '#0e1a14';
  ctx.font = '24px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    'Payment after work completion. Any extra service will be charged separately.',
    L + 28,
    y + 41,
  );
  y += 190;

  // Signatures
  ctx.strokeStyle = '#0e1a14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(L, y);
  ctx.lineTo(L + 390, y);
  ctx.moveTo(R - 390, y);
  ctx.lineTo(R, y);
  ctx.stroke();

  ctx.font = '23px Georgia, serif';
  ctx.fillStyle = '#0e1a14';
  ctx.textAlign = 'center';
  ctx.fillText('Customer', L + 195, y + 38);
  drawWordmark(ctx, R - 195, y + 38, 25, 'center');
  y += 118;

  // Thank-you line with website-styled GreenClean wordmark
  ctx.save();
  const tyPrefix = 'Thank you for choosing ';
  const tySuffix = '.';
  ctx.font = '26px Georgia, serif';
  const pw = ctx.measureText(tyPrefix).width;
  const sw = ctx.measureText(tySuffix).width;
  ctx.font = '700 26px "Figtree Variable", Arial, sans-serif';
  const ww = ctx.measureText('Green').width + ctx.measureText('Clean').width;
  const startX = W / 2 - (pw + ww + sw) / 2;

  ctx.textAlign = 'left';
  ctx.font = '26px Georgia, serif';
  ctx.fillStyle = '#00555a';
  ctx.fillText(tyPrefix, startX, y);
  drawWordmark(ctx, startX + pw, y, 26, 'left');
  ctx.font = '26px Georgia, serif';
  ctx.fillStyle = '#00555a';
  ctx.fillText(tySuffix, startX + pw + ww, y);
  ctx.restore();

  // Trigger download
  const blob = canvasToPdfBlob(canvas);
  const a = document.createElement('a');
  const safeNo = data.invoiceNo.replace(/[^a-zA-Z0-9_-]/g, '');
  a.href = URL.createObjectURL(blob);
  a.download = `greenclean-invoice-${safeNo || data.bookingDate}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
