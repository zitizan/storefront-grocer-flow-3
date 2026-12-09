import type { PlatformUser } from '../types';

export type CredentialMethod = 'google' | 'email' | 'mobile';

export function normalizeLoginEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeLoginPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('974') && digits.length >= 11) {
    return digits.slice(-8);
  }
  if (digits.length === 8) {
    return digits;
  }
  return digits.length > 8 ? digits.slice(-8) : digits;
}

export function formatLoginPhone(phone: string): string {
  const trimmed = phone.trim();
  const rawDigits = trimmed.replace(/\D/g, '');
  if (!rawDigits) return '';
  if (rawDigits.length === 8) {
    return `+974 ${rawDigits.slice(0, 4)} ${rawDigits.slice(4, 8)}`;
  }
  if (rawDigits.startsWith('974') && rawDigits.length === 11) {
    const local = rawDigits.slice(3);
    return `+974 ${local.slice(0, 4)} ${local.slice(4, 8)}`;
  }
  return trimmed.startsWith('+') ? trimmed : `+${rawDigits}`;
}

export function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeLoginEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export function findPlatformUserByIdentifier(
  users: PlatformUser[],
  identifier: string,
  method?: Exclude<CredentialMethod, 'google'>,
): PlatformUser | undefined {
  const trimmed = identifier.trim();
  if (!trimmed) return undefined;

  if (method === 'email' || (!method && trimmed.includes('@'))) {
    const normalizedEmail = normalizeLoginEmail(trimmed);
    return users.find((u) => normalizeLoginEmail(u.email) === normalizedEmail);
  }

  const normalizedPhone = normalizeLoginPhone(trimmed);
  if (normalizedPhone.length < 8) return undefined;

  return users.find((u) => {
    if (!u.phone) return false;
    return normalizeLoginPhone(u.phone) === normalizedPhone;
  });
}

export function validateCredentialInput(input: {
  method: Exclude<CredentialMethod, 'google'>;
  email?: string;
  phone?: string;
  password: string;
  minPasswordLength?: number;
}): { ok: boolean; error?: string } {
  const minLen = input.minPasswordLength ?? 4;
  const pass = input.password.trim();

  if (input.method === 'email') {
    const cleanEmail = normalizeLoginEmail(input.email || '');
    if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
  } else {
    const phoneDigits = normalizeLoginPhone(input.phone || '');
    if (phoneDigits.length < 8) {
      return {
        ok: false,
        error: 'Please enter a valid mobile number (at least 8 digits).',
      };
    }
  }

  if (pass.length < minLen) {
    return {
      ok: false,
      error: `Password must be at least ${minLen} characters.`,
    };
  }

  return { ok: true };
}
