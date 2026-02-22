// SnapShare — Core Types (Security-Hardened)

export type ConnectionStatus =
  | "idle"
  | "waiting"
  | "connecting"
  | "awaiting-acceptance"  // sender waits for receiver to accept
  | "pending-approval"     // receiver sees incoming request
  | "key-exchange"         // ECDH key exchange in progress
  | "connected"
  | "transferring"
  | "completed"
  | "error";

export interface FileMetadata {
  name: string;
  size: number;
  type: string;
  totalChunks: number;
}

// ──────────────────────────────────────────────
// Handshake Protocol Messages (A01:2021 — Broken Access Control)
// ──────────────────────────────────────────────

/** Step 1 — Sender requests permission to connect */
export interface ConnectionRequestMessage {
  kind: "connection-request";
  /** One-time session token for this connection */
  sessionToken: string;
}

/** Step 2 — Receiver accepts or rejects */
export interface ConnectionResponseMessage {
  kind: "connection-response";
  accepted: boolean;
  sessionToken: string;
}

/** Step 3a — Key exchange: sender sends public key */
export interface KeyExchangeMessage {
  kind: "key-exchange";
  publicKey: JsonWebKey;
  sessionToken: string;
}

/** Step 3b — Key exchange: receiver responds with their public key */
export interface KeyExchangeAckMessage {
  kind: "key-exchange-ack";
  publicKey: JsonWebKey;
  sessionToken: string;
}

// ──────────────────────────────────────────────
// File Transfer Messages
// ──────────────────────────────────────────────

/** Sent before file data so the receiver can allocate resources */
export interface FileStartMessage {
  kind: "file-start";
  meta: FileMetadata;
}

/** One chunk of encrypted file data */
export interface FileChunkMessage {
  kind: "file-chunk";
  index: number;
  /** AES-GCM encrypted chunk (IV prepended) */
  data: ArrayBuffer;
}

/** Signals that the entire file has been sent */
export interface FileEndMessage {
  kind: "file-end";
  /** SHA-256 hash of the original plaintext for integrity verification */
  integrityHash: string;
}

/** Flow-control: receiver asks for next batch */
export interface FileAckMessage {
  kind: "file-ack";
  index: number;
}

export type PeerMessage =
  | ConnectionRequestMessage
  | ConnectionResponseMessage
  | KeyExchangeMessage
  | KeyExchangeAckMessage
  | FileStartMessage
  | FileChunkMessage
  | FileEndMessage
  | FileAckMessage;

export interface TransferProgress {
  fileName: string;
  fileSize: number;
  transferred: number;
  percentage: number;
  speed: number; // bytes/sec
}

// ──────────────────────────────────────────────
// Incoming Connection Request (shown in UI)
// ──────────────────────────────────────────────

export interface IncomingRequest {
  peerId: string;
  sessionToken: string;
}
