/** Digits and a leading plus only, for a `tel:` link. Null when nothing dialable is left. */
export function telHref(phone: string): string | null {
  const cleaned = phone.trim().replace(/(?!^\+)[^\d]/g, "");
  return /\d{5,}/.test(cleaned) ? `tel:${cleaned}` : null;
}

/**
 * The wa.me number for an Indonesian mobile number written as 0812…, 62812… or
 * +62 812…. WhatsApp only works on mobile numbers, so landlines (021…) and
 * anything unusual get null and keep just the phone link.
 */
export function whatsappNumber(phone: string): string | null {
  let digits = phone.trim().replace(/[\s().-]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  // Mobile numbers start 081–089; 0800 is a toll-free prefix.
  return /^628[1-9]\d{6,10}$/.test(digits) ? digits : null;
}
