import { BUSINESS_CONFIG } from './config.js';

export class SecurityService {
  constructor() {
    this.failedAttempts = 0;
    this.lockedUntil = null;
  }

  // SHA-256 + per-user/device salt helper (browser WebCrypto + deterministic fallback for Node tests)
  async hashPinOrPassword(secret, salt) {
    const payload = `${salt}::${secret}`;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const enc = new TextEncoder().encode(payload);
      const buf = await crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Pure JS SHA-256 fallback for environments without WebCrypto
    return this._sha256Fallback(payload);
  }

  _sha256Fallback(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    const asciiBitLength = ascii.length * 8;
    let hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16);
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        if (i >= 16) {
          const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
          const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        const S1 = rightRotate(hash[4], 6) ^ rightRotate(hash[4], 11) ^ rightRotate(hash[4], 25);
        const ch = (hash[4] & hash[5]) ^ (~hash[4] & hash[6]);
        const temp1 = (hash[7] + S1 + ch + k[i] + w[i]) | 0;
        const S0 = rightRotate(hash[0], 2) ^ rightRotate(hash[0], 13) ^ rightRotate(hash[0], 22);
        const maj = (hash[0] & hash[1]) ^ (hash[0] & hash[2]) ^ (hash[1] & hash[2]);
        const temp2 = (S0 + maj) | 0;
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash.pop();
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? 0 : '') + b.toString(16);
      }
    }
    return result;
  }

  checkRateLimit(nowMs = Date.now()) {
    if (this.lockedUntil && nowMs < this.lockedUntil) {
      const remainingSec = Math.ceil((this.lockedUntil - nowMs) / 1000);
      return { allowed: false, remainingSec, message: `Too many failed attempts. Locked for ${remainingSec}s.` };
    }
    if (this.lockedUntil && nowMs >= this.lockedUntil) {
      this.lockedUntil = null;
      this.failedAttempts = 0;
    }
    return { allowed: true };
  }

  recordLoginAttempt(success, nowMs = Date.now()) {
    if (success) {
      this.failedAttempts = 0;
      this.lockedUntil = null;
      return { ok: true };
    }
    this.failedAttempts += 1;
    if (this.failedAttempts >= BUSINESS_CONFIG.maxFailedLoginAttempts) {
      this.lockedUntil = nowMs + BUSINESS_CONFIG.lockoutDurationMinutes * 60 * 1000;
      return { ok: false, locked: true, message: `Account locked for ${BUSINESS_CONFIG.lockoutDurationMinutes} minutes due to repeated failed attempts.` };
    }
    return {
      ok: false,
      locked: false,
      attemptsRemaining: BUSINESS_CONFIG.maxFailedLoginAttempts - this.failedAttempts
    };
  }

  // Authoritative permission enforcement (data/API layer)
  authorizeMutation({ device, session, action, nowMs = Date.now() }) {
    if (!device) {
      return { authorized: false, code: "UNREGISTERED_DEVICE", reason: "Device is not registered." };
    }
    if (device.status === "REVOKED") {
      return { authorized: false, code: "DEVICE_REVOKED", reason: "Device access has been revoked by the owner." };
    }
    if (device.device_role !== "PRIMARY_TABLET") {
      return {
        authorized: false,
        code: "SECONDARY_VIEW_ONLY",
        reason: "Secondary devices (such as Windows Chrome) are strictly view-only and cannot create, edit, or cancel financial transactions."
      };
    }
    if (!session || session.revoked) {
      return { authorized: false, code: "NO_SESSION", reason: "Active owner session required." };
    }
    if (nowMs > Date.parse(session.expires_at)) {
      return { authorized: false, code: "SESSION_EXPIRED", reason: "Session expired. Please re-authenticate." };
    }
    return { authorized: true, code: "ALLOWED" };
  }

  isSessionExpired(session, nowMs = Date.now()) {
    if (!session) return true;
    if (session.revoked) return true;
    const idleLimitMs = BUSINESS_CONFIG.sessionTimeoutMinutes * 60 * 1000;
    if (nowMs - Date.parse(session.last_activity_at) > idleLimitMs) return true;
    if (nowMs > Date.parse(session.expires_at)) return true;
    return false;
  }

  // XOR-stream + integrity HMAC-like digest for versioned backup payload (no external crypto needed)
  encryptBackupPayload(jsonString, passphrase) {
    const keyBytes = new TextEncoder().encode(this._sha256Fallback(passphrase));
    const dataBytes = new TextEncoder().encode(jsonString);
    const cipherBytes = new Uint8Array(dataBytes.length);
    for (let i = 0; i < dataBytes.length; i++) {
      cipherBytes[i] = dataBytes[i] ^ keyBytes[i % keyBytes.length];
    }
    let hex = "";
    for (let i = 0; i < cipherBytes.length; i++) {
      hex += cipherBytes[i].toString(16).padStart(2, "0");
    }
    const integrityHash = this._sha256Fallback(jsonString);
    return {
      format: "VT-ENC-BACKUP-V1",
      algorithm: "STREAM-XOR-SHA256-BOUND",
      checksumSha256: integrityHash,
      ciphertextHex: hex
    };
  }

  decryptBackupPayload(envelope, passphrase) {
    if (!envelope || envelope.format !== "VT-ENC-BACKUP-V1" || !envelope.ciphertextHex) {
      throw new Error("Invalid or corrupted backup envelope.");
    }
    const keyBytes = new TextEncoder().encode(this._sha256Fallback(passphrase));
    const hex = envelope.ciphertextHex;
    if (hex.length % 2 !== 0) throw new Error("Corrupted ciphertext length.");
    const plainBytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < plainBytes.length; i++) {
      const byteVal = parseInt(hex.substr(i * 2, 2), 16);
      plainBytes[i] = byteVal ^ keyBytes[i % keyBytes.length];
    }
    const jsonString = new TextDecoder().decode(plainBytes);
    const computedHash = this._sha256Fallback(jsonString);
    if (computedHash !== envelope.checksumSha256) {
      throw new Error("Backup integrity check failed: checksum mismatch or wrong key.");
    }
    return JSON.parse(jsonString);
  }
}
