/**
 * Local offline PIN Lock & 1-Time Recovery Key security module.
 * Uses native Web Crypto API (`crypto.subtle.digest('SHA-256', ...)`) with
 * per-credential random 128-bit salts (`crypto.getRandomValues`).
 * NEVER stores plain-text PINs or recovery codes anywhere.
 */

export type PinLength = 4 | 6;
export type AutoLockMinutes = 0 | 1 | 5;

export interface PinLockConfig {
  enabled: boolean;
  pinLength: PinLength;
  pinSalt: string;
  pinHash: string;
  recoverySalt: string;
  recoveryHash: string;
  autoLockMinutes: AutoLockMinutes;
  updatedAt: string;
}

const PIN_CONFIG_STORAGE_KEY = 'masareefak_pin_lock_v1';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateRandomSalt(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function generateRecoveryCode(): string {
  const buf = new Uint8Array(8);
  crypto.getRandomValues(buf);
  const chars = Array.from(buf, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  return `MSRF-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export function normalizeRecoveryCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

export async function sha256Salted(secret: string, salt: string): Promise<string> {
  const payload = new TextEncoder().encode(`${salt}:${secret}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return bytesToHex(new Uint8Array(digest));
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createPinLockConfig(
  pin: string,
  pinLength: PinLength,
  autoLockMinutes: AutoLockMinutes = 1
): Promise<{ config: PinLockConfig; recoveryCodePlain: string }> {
  if (!/^\d{4}$|^\d{6}$/.test(pin) || pin.length !== pinLength) {
    throw new Error('PIN must be exactly 4 or 6 digits');
  }

  const pinSalt = generateRandomSalt(16);
  const pinHash = await sha256Salted(pin, pinSalt);

  const recoveryCodePlain = generateRecoveryCode();
  const recoverySalt = generateRandomSalt(16);
  const recoveryHash = await sha256Salted(normalizeRecoveryCode(recoveryCodePlain), recoverySalt);

  return {
    config: {
      enabled: true,
      pinLength,
      pinSalt,
      pinHash,
      recoverySalt,
      recoveryHash,
      autoLockMinutes,
      updatedAt: new Date().toISOString(),
    },
    recoveryCodePlain,
  };
}

export async function verifyPin(pin: string, config: PinLockConfig): Promise<boolean> {
  if (!config.enabled || !config.pinHash || !config.pinSalt) return false;
  const candidate = await sha256Salted(pin, config.pinSalt);
  return timingSafeEqualHex(candidate, config.pinHash);
}

export async function verifyRecoveryCode(
  recoveryInput: string,
  config: PinLockConfig
): Promise<boolean> {
  if (!config.enabled || !config.recoveryHash || !config.recoverySalt) return false;
  const normalized = normalizeRecoveryCode(recoveryInput);
  if (normalized.length < 8) return false;
  const candidate = await sha256Salted(normalized, config.recoverySalt);
  return timingSafeEqualHex(candidate, config.recoveryHash);
}

export function loadPinLockConfig(): PinLockConfig | null {
  try {
    const raw = localStorage.getItem(PIN_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinLockConfig>;
    if (
      parsed &&
      parsed.enabled === true &&
      (parsed.pinLength === 4 || parsed.pinLength === 6) &&
      typeof parsed.pinHash === 'string' &&
      typeof parsed.pinSalt === 'string' &&
      typeof parsed.recoveryHash === 'string' &&
      typeof parsed.recoverySalt === 'string'
    ) {
      return {
        enabled: true,
        pinLength: parsed.pinLength,
        pinSalt: parsed.pinSalt,
        pinHash: parsed.pinHash,
        recoverySalt: parsed.recoverySalt,
        recoveryHash: parsed.recoveryHash,
        autoLockMinutes:
          parsed.autoLockMinutes === 0 || parsed.autoLockMinutes === 5
            ? parsed.autoLockMinutes
            : 1,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function savePinLockConfig(config: PinLockConfig | null): void {
  try {
    if (!config || !config.enabled) {
      localStorage.removeItem(PIN_CONFIG_STORAGE_KEY);
    } else {
      localStorage.setItem(PIN_CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore storage quota errors
  }
}
