import { env } from 'cloudflare:workers';

interface TelegramEnv {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getTelegramConfig(): { token: string; chatId: string } | null {
  const e = env as unknown as TelegramEnv;
  const token = (e.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (e.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return null;
  return { token, chatId };
}

export async function sendTelegramAlert(htmlMessage: string): Promise<boolean> {
  const cfg = getTelegramConfig();
  if (!cfg) {
    console.log(JSON.stringify({ message: 'telegram_skipped_not_configured' }));
    return false;
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text: htmlMessage,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.error(
        JSON.stringify({
          message: 'telegram_send_failed',
          status: res.status,
          body: body.slice(0, 200),
        }),
      );
      return false;
    }

    console.log(JSON.stringify({ message: 'telegram_alert_sent' }));
    return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'telegram_send_error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return false;
  }
}

export function formatBookingTelegramMessage(data: {
  referenceCode: string;
  name: string;
  phone: string;
  service: string;
  area: string;
  address: string;
  date: string;
  slot: string;
  frequency: string;
  flatSize?: string | null;
  packageName?: string | null;
  estimatedTotal?: number | null;
  note?: string | null;
  lang: 'en' | 'bn';
}): string {
  const lines = [
    `🧹 <b>New Booking #${escapeHtml(data.referenceCode)}</b>`,
    `👤 <b>Name:</b> ${escapeHtml(data.name)}`,
    `📞 <b>Phone:</b> ${escapeHtml(data.phone)}`,
    `🛠 <b>Service:</b> ${escapeHtml(data.service)}`,
  ];
  if (data.packageName) {
    lines.push(
      `📦 <b>Package:</b> ${escapeHtml(data.packageName)}${data.flatSize ? ` (Size: ${escapeHtml(data.flatSize)})` : ''}`,
    );
  }
  lines.push(`📍 <b>Area:</b> ${escapeHtml(data.area)}`);
  lines.push(`🏠 <b>Address:</b> ${escapeHtml(data.address)}`);
  lines.push(`📅 <b>Visit:</b> ${escapeHtml(data.date)} (${escapeHtml(data.slot)})`);
  if (data.frequency && data.frequency !== 'once') {
    lines.push(`🔁 <b>Frequency:</b> ${escapeHtml(data.frequency)}`);
  }
  if (typeof data.estimatedTotal === 'number' && data.estimatedTotal > 0) {
    lines.push(`💰 <b>Total:</b> ৳${data.estimatedTotal.toLocaleString('en-IN')}`);
  }
  if (data.note) {
    lines.push(`📝 <b>Note:</b> ${escapeHtml(data.note)}`);
  }
  lines.push('');
  lines.push(`🔗 <a href="https://greencleanbd.com/admin">Open Admin Panel</a>`);
  return lines.join('\n');
}

export function formatInquiryTelegramMessage(data: {
  referenceCode: string;
  kind: string;
  name: string;
  phone: string;
  detail?: string | null;
  message?: string | null;
}): string {
  const lines = [
    `📩 <b>New Inquiry (${escapeHtml(data.kind)})</b>`,
    `🔖 <b>Ref:</b> ${escapeHtml(data.referenceCode)}`,
    `👤 <b>Name:</b> ${escapeHtml(data.name)}`,
    `📞 <b>Phone:</b> ${escapeHtml(data.phone)}`,
  ];
  if (data.detail) {
    lines.push(`ℹ️ <b>Details:</b> ${escapeHtml(data.detail)}`);
  }
  if (data.message) {
    lines.push(`💬 <b>Message:</b> ${escapeHtml(data.message)}`);
  }
  lines.push('');
  lines.push(`🔗 <a href="https://greencleanbd.com/admin">Open Admin Panel</a>`);
  return lines.join('\n');
}
