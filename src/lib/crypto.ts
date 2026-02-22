/**
 * SnapShare — End-to-End Encryption layer (A02:2021 — Cryptographic Failures)
 *
 * Provides AES-256-GCM encryption/decryption on top of DTLS-SRTP.
 * The signaling server (PeerJS cloud) never sees plaintext file data.
 *
 * Key exchange:  ECDH (P-256) ephemeral key pair + HKDF derivation.
 * Each session generates a fresh key pair — perfect forward secrecy.
 *
 * Flow:
 *   1. Both peers generate an ECDH key pair.
 *   2. They exchange public keys over the (already DTLS-encrypted) data channel.
 *   3. Each peer derives a shared AES-256-GCM key via HKDF.
 *   4. Every file chunk is encrypted before send, decrypted after receive.
 *   5. A unique 12-byte IV is generated per chunk (prepended to ciphertext).
 */

// ──────────────────────────────────────────────
// Key Generation
// ──────────────────────────────────────────────

const ECDH_PARAMS: EcKeyGenParams = { name: "ECDH", namedCurve: "P-256" };
const AES_KEY_LENGTH = 256; // bits
const IV_LENGTH = 12; // bytes — recommended for AES-GCM
const HKDF_SALT = new Uint8Array(16); // zero-salt is fine when key material is already high-entropy ECDH output
const HKDF_INFO = new TextEncoder().encode("SnapShare-E2EE-v1");

export interface E2EEKeyPair {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
}

/**
 * Generate an ephemeral ECDH key pair for this session.
 */
export async function generateKeyPair(): Promise<E2EEKeyPair> {
  const kp = await crypto.subtle.generateKey(ECDH_PARAMS, false, [
    "deriveKey",
    "deriveBits",
  ]);
  return { publicKey: kp.publicKey, privateKey: kp.privateKey };
}

/**
 * Export a CryptoKey (public) to a transferable JWK.
 */
export async function exportPublicKey(
  key: CryptoKey
): Promise<JsonWebKey> {
  return crypto.subtle.exportKey("jwk", key);
}

/**
 * Import a JWK public key received from the remote peer.
 */
export async function importPublicKey(
  jwk: JsonWebKey
): Promise<CryptoKey> {
  return crypto.subtle.importKey("jwk", jwk, ECDH_PARAMS, false, []);
}

// ──────────────────────────────────────────────
// Shared Secret Derivation
// ──────────────────────────────────────────────

/**
 * Derive an AES-256-GCM key from our private key + remote public key
 * using ECDH → HKDF.
 */
export async function deriveSharedKey(
  privateKey: CryptoKey,
  remotePublicKey: CryptoKey
): Promise<CryptoKey> {
  // Step 1: ECDH → raw bits
  const rawBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: remotePublicKey },
    privateKey,
    256
  );

  // Step 2: Import raw bits as HKDF key material
  const hkdfKey = await crypto.subtle.importKey(
    "raw",
    rawBits,
    "HKDF",
    false,
    ["deriveKey"]
  );

  // Step 3: HKDF → AES-GCM key
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: HKDF_SALT,
      info: HKDF_INFO,
    },
    hkdfKey,
    { name: "AES-GCM", length: AES_KEY_LENGTH },
    false,
    ["encrypt", "decrypt"]
  );
}

// ──────────────────────────────────────────────
// Encrypt / Decrypt
// ──────────────────────────────────────────────

/**
 * Encrypt a chunk (ArrayBuffer) with AES-256-GCM.
 * Returns IV (12 bytes) || ciphertext.
 */
export async function encryptChunk(
  key: CryptoKey,
  plaintext: ArrayBuffer
): Promise<ArrayBuffer> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );

  // Prepend IV to ciphertext so receiver can extract it
  const result = new Uint8Array(IV_LENGTH + ciphertext.byteLength);
  result.set(iv, 0);
  result.set(new Uint8Array(ciphertext), IV_LENGTH);
  return result.buffer;
}

/**
 * Decrypt a chunk previously encrypted with encryptChunk().
 * Expects IV (12 bytes) || ciphertext.
 */
export async function decryptChunk(
  key: CryptoKey,
  data: ArrayBuffer
): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(data);
  const iv = bytes.slice(0, IV_LENGTH);
  const ciphertext = bytes.slice(IV_LENGTH);

  return crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );
}

/**
 * Securely zero-out an ArrayBuffer (best-effort in JS).
 */
export function zeroBuffer(buf: ArrayBuffer): void {
  new Uint8Array(buf).fill(0);
}
