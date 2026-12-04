const SIX_DIGIT_HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;
const THREE_DIGIT_HEX_REGEX = /^#[0-9A-Fa-f]{3}$/;

export function isValidHexColor(raw: string | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return SIX_DIGIT_HEX_REGEX.test(withHash) || THREE_DIGIT_HEX_REGEX.test(withHash);
}

export function normalizeHexColor(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (SIX_DIGIT_HEX_REGEX.test(withHash)) {
    return withHash.toUpperCase();
  }
  if (THREE_DIGIT_HEX_REGEX.test(withHash)) {
    const r = withHash[1];
    const g = withHash[2];
    const b = withHash[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function getRelativeLuminance(hex: string): number {
  const normalized = normalizeHexColor(hex, '#000000');
  const rRaw = parseInt(normalized.slice(1, 3), 16) / 255;
  const gRaw = parseInt(normalized.slice(3, 5), 16) / 255;
  const bRaw = parseInt(normalized.slice(5, 7), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  return 0.2126 * toLinear(rRaw) + 0.7152 * toLinear(gRaw) + 0.0722 * toLinear(bRaw);
}

export function getReadableContrastColor(
  bgHex: string,
  darkInk = '#091308',
  lightInk = '#FFFFFF',
): string {
  const bgLum = getRelativeLuminance(bgHex);
  const darkLum = getRelativeLuminance(darkInk);
  const lightLum = getRelativeLuminance(lightInk);

  const contrastWithDark = (Math.max(bgLum, darkLum) + 0.05) / (Math.min(bgLum, darkLum) + 0.05);
  const contrastWithLight =
    (Math.max(bgLum, lightLum) + 0.05) / (Math.min(bgLum, lightLum) + 0.05);

  return contrastWithDark >= contrastWithLight ? darkInk : lightInk;
}
