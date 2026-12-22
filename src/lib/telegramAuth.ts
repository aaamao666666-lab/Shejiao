export function normalizeTelegramHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/\/.*$/, '')
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  if (/^\+?\d{7,15}$/.test(cleaned)) {
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  }
  return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
}

export function isValidLoggableTelegramHandle(normalized: string): boolean {
  if (!normalized) return false;
  // Official Telegram @username rule: 5-32 chars starting with a letter, letters/digits/underscore
  if (/^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(normalized)) {
    return true;
  }
  // International phone number format (+countrycode and digits)
  if (/^\+\d{7,15}$/.test(normalized)) {
    return true;
  }
  return false;
}

export function getTelegramUrlForHandle(normalized: string): string | null {
  if (normalized.startsWith('@')) {
    return `https://t.me/${encodeURIComponent(normalized.slice(1))}`;
  }
  return null;
}

export function normalizeWhatsappContact(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(wa\.me|api\.whatsapp\.com\/send\?phone=)\/?/i, '')
    .replace(/\s+/g, ' ')
    .slice(0, 48);
  return cleaned;
}
