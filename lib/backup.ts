import { isRecord, isTimestamp, validateData, type WealthData } from './wealth';

const format = 'stillworth-encrypted-backup';
const version = 1;
const iterations = 600_000;
const encoder = new TextEncoder();
const aad = encoder.encode(`${format}:${version}`);

export const maxBackupBytes = 64 * 1024 * 1024;

export interface BackupPreview {
  createdAt: string;
  data: WealthData;
}

function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let raw = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    raw += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(raw);
}

function fromBase64(value: unknown): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string') throw new Error('Invalid backup encoding.');
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, usage: 'encrypt' | 'decrypt') {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

export async function encryptBackup(data: WealthData, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, 'encrypt');
  const payload = encoder.encode(JSON.stringify({ createdAt: new Date().toISOString(), data }));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, payload);
  const result = JSON.stringify({ format, version, salt: toBase64(salt.buffer), iv: toBase64(iv.buffer), ciphertext: toBase64(ciphertext) });
  if (result.length > maxBackupBytes) throw new Error('This backup is too large to export.');
  return result;
}

export async function decryptBackup(file: File, passphrase: string): Promise<BackupPreview> {
  if (file.size > maxBackupBytes) throw new Error('Choose a Stillworth backup file under 64 MB.');

  let iv: Uint8Array<ArrayBuffer>;
  let salt: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  try {
    const envelope: unknown = JSON.parse(await file.text());
    if (!isRecord(envelope) || envelope.format !== format || envelope.version !== version) throw new Error();
    iv = fromBase64(envelope.iv);
    salt = fromBase64(envelope.salt);
    ciphertext = fromBase64(envelope.ciphertext);
    if (iv.length !== 12 || salt.length !== 16 || ciphertext.length <= 16) throw new Error();
  } catch {
    throw new Error('Choose a valid Stillworth encrypted backup file.');
  }

  const key = await deriveKey(passphrase, salt, 'decrypt');
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, ciphertext);
  } catch {
    throw new Error('This backup could not be unlocked. Check the passphrase or choose another file.');
  }
  try {
    const payload: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext));
    if (isRecord(payload) && isTimestamp(payload.createdAt) && validateData(payload.data)) {
      return { createdAt: payload.createdAt, data: payload.data };
    }
  } catch {
    // Invalid decrypted content is handled below, before any data can be written.
  }
  throw new Error('The accounts or history in this backup are invalid.');
}
