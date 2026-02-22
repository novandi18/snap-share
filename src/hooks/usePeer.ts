"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Peer, { DataConnection } from "peerjs";
import type {
  ConnectionStatus,
  FileMetadata,
  IncomingRequest,
  PeerMessage,
  TransferProgress,
} from "@/lib/types";
import {
  chunksToBlob,
  downloadBlob,
  fileToChunks,
  getTotalChunks,
} from "@/lib/chunking";
import {
  generateKeyPair,
  exportPublicKey,
  importPublicKey,
  deriveSharedKey,
  encryptChunk,
  decryptChunk,
  type E2EEKeyPair,
} from "@/lib/crypto";
import {
  validateFileMetadata,
  validateChunkIndex,
  sanitizeFilename,
  isValidSnapId,
  MAX_FILE_SIZE,
} from "@/lib/sanitize";
import {
  createConnectionLimiter,
  createMessageLimiter,
  createSessionTimer,
  ConnectionTracker,
  isSafeAllocation,
  type RateLimiter,
} from "@/lib/ratelimit";

// ---------- Helpers ----------

/**
 * Generate a cryptographically secure Snap ID.
 * Uses crypto.getRandomValues for CSPRNG (A01:2021).
 */
function generateSnapId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
  let id = "";
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  for (const byte of arr) id += chars[byte % chars.length];
  return `SNAP-${id}`;
}

/**
 * Generate a cryptographically secure one-time session token.
 * 32 bytes of randomness → 64 hex chars.
 */
function generateSessionToken(): string {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Compute SHA-256 hash of an ArrayBuffer for integrity verification.
 */
async function sha256(data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

/**
 * Wait until the data channel bufferedAmount drops below a threshold.
 * Prevents overwhelming the SCTP send buffer.
 */
function waitForDrain(
  conn: DataConnection,
  threshold = 256 * 1024
): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      const dc = (conn as unknown as { _dc?: RTCDataChannel })._dc;
      const buffered = dc?.bufferedAmount ?? 0;
      if (buffered < threshold) {
        resolve();
      } else {
        setTimeout(check, 20);
      }
    };
    check();
  });
}

// ---------- Hook ----------

export interface UsePeerReturn {
  peerId: string | null;
  status: ConnectionStatus;
  progress: TransferProgress | null;
  sendFile: (file: File) => Promise<void>;
  connectTo: (remotePeerId: string) => void;
  disconnect: () => void;
  error: string | null;
  incomingFile: { blob: Blob; meta: FileMetadata } | null;
  clearIncoming: () => void;
  /** Incoming connection request that needs explicit approval */
  incomingRequest: IncomingRequest | null;
  acceptConnection: () => void;
  rejectConnection: () => void;
  /** Whether E2EE key exchange has completed */
  isEncrypted: boolean;
}

export function usePeer(): UsePeerReturn {
  const [peerId, setPeerId] = useState<string | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [progress, setProgress] = useState<TransferProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isEncrypted, setIsEncrypted] = useState(false);
  const [incomingFile, setIncomingFile] = useState<{
    blob: Blob;
    meta: FileMetadata;
  } | null>(null);
  const [incomingRequest, setIncomingRequest] =
    useState<IncomingRequest | null>(null);

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);

  // Security refs
  const keyPairRef = useRef<E2EEKeyPair | null>(null);
  const sharedKeyRef = useRef<CryptoKey | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const connLimiterRef = useRef<RateLimiter>(createConnectionLimiter());
  const msgLimiterRef = useRef<RateLimiter>(createMessageLimiter());
  const connTrackerRef = useRef<ConnectionTracker>(new ConnectionTracker());
  const sessionTimerCancelRef = useRef<(() => void) | null>(null);

  // Receive-side buffers
  const incomingMetaRef = useRef<FileMetadata | null>(null);
  const chunksRef = useRef<ArrayBuffer[]>([]);
  const receivedBytesRef = useRef(0);
  const startTimeRef = useRef(0);
  const plaintextHasherRef = useRef<ArrayBuffer[]>([]);

  // ---- Tear down helpers ----

  const cleanup = useCallback(() => {
    connRef.current?.close();
    connRef.current = null;
    sharedKeyRef.current = null;
    sessionTokenRef.current = null;
    incomingMetaRef.current = null;
    chunksRef.current = [];
    plaintextHasherRef.current = [];
    receivedBytesRef.current = 0;
    setIsEncrypted(false);
    setIncomingRequest(null);

    // Cancel session timer
    sessionTimerCancelRef.current?.();
    sessionTimerCancelRef.current = null;
  }, []);

  const disconnect = useCallback(() => {
    cleanup();
    peerRef.current?.destroy();
    peerRef.current = null;
    keyPairRef.current = null;
    setPeerId(null);
    setStatus("idle");
    setProgress(null);
    setError(null);
    setIncomingFile(null);
  }, [cleanup]);

  // ---- ECDH Key Exchange (A02:2021) ----

  const performKeyExchange = useCallback(
    async (conn: DataConnection, isInitiator: boolean) => {
      setStatus("key-exchange");

      // Generate ephemeral key pair
      const kp = await generateKeyPair();
      keyPairRef.current = kp;

      const pubJwk = await exportPublicKey(kp.publicKey);
      const token = sessionTokenRef.current!;

      if (isInitiator) {
        // Sender: send our public key first
        conn.send({
          kind: "key-exchange",
          publicKey: pubJwk,
          sessionToken: token,
        });
      } else {
        // Receiver: send our public key as ACK
        conn.send({
          kind: "key-exchange-ack",
          publicKey: pubJwk,
          sessionToken: token,
        });
      }
    },
    []
  );

  const completeKeyExchange = useCallback(
    async (remoteJwk: JsonWebKey) => {
      const kp = keyPairRef.current;
      if (!kp) return;

      const remoteKey = await importPublicKey(remoteJwk);
      const shared = await deriveSharedKey(kp.privateKey, remoteKey);
      sharedKeyRef.current = shared;
      setIsEncrypted(true);
      setStatus("connected");
    },
    []
  );

  // ---- Accept / Reject incoming connection (A01:2021) ----

  const acceptConnection = useCallback(() => {
    const conn = connRef.current;
    const req = incomingRequest;
    if (!conn || !req) return;

    sessionTokenRef.current = req.sessionToken;
    conn.send({
      kind: "connection-response",
      accepted: true,
      sessionToken: req.sessionToken,
    });
    setIncomingRequest(null);

    // Start session expiry timer (A07:2021)
    sessionTimerCancelRef.current = createSessionTimer(() => {
      setError("Session expired — reconnect for a new session.");
      cleanup();
      setStatus("error");
    });

    // Proceed to key exchange
    performKeyExchange(conn, false);
  }, [incomingRequest, performKeyExchange, cleanup]);

  const rejectConnection = useCallback(() => {
    const conn = connRef.current;
    const req = incomingRequest;
    if (!conn || !req) return;

    conn.send({
      kind: "connection-response",
      accepted: false,
      sessionToken: req.sessionToken,
    });
    setIncomingRequest(null);
    conn.close();
    connRef.current = null;
    setStatus("waiting");
  }, [incomingRequest]);

  // ---- Wire up a DataConnection ----

  const wireConnection = useCallback(
    (conn: DataConnection, isInitiator: boolean) => {
      connRef.current = conn;
      setStatus("connecting");

      conn.on("open", () => {
        if (isInitiator) {
          // Sender: send connection request and wait for acceptance
          const token = generateSessionToken();
          sessionTokenRef.current = token;
          conn.send({
            kind: "connection-request",
            sessionToken: token,
          });
          setStatus("awaiting-acceptance");

          // Start session expiry timer
          sessionTimerCancelRef.current = createSessionTimer(() => {
            setError("Session expired — reconnect for a new session.");
            cleanup();
            setStatus("error");
          });
        }
        // Receiver side: handled when connection-request message arrives
      });

      conn.on("data", (raw: unknown) => {
        // Rate-limit incoming messages (A04:2021)
        if (!msgLimiterRef.current.tryConsume()) {
          setError("Rate limit exceeded — possible flood detected.");
          conn.close();
          setStatus("error");
          return;
        }

        const msg = raw as PeerMessage;
        if (!msg || typeof msg !== "object" || !("kind" in msg)) return;

        switch (msg.kind) {
          // ── Handshake: Connection Request ──
          case "connection-request": {
            if (!isInitiator) {
              // Validate session token format
              if (
                typeof msg.sessionToken !== "string" ||
                msg.sessionToken.length !== 64
              ) {
                conn.close();
                return;
              }
              setIncomingRequest({
                peerId: conn.peer,
                sessionToken: msg.sessionToken,
              });
              setStatus("pending-approval");
            }
            break;
          }

          // ── Handshake: Connection Response ──
          case "connection-response": {
            if (isInitiator) {
              if (
                msg.sessionToken !== sessionTokenRef.current ||
                typeof msg.accepted !== "boolean"
              ) {
                conn.close();
                return;
              }
              if (msg.accepted) {
                performKeyExchange(conn, true);
              } else {
                setError("Connection was rejected by the peer.");
                conn.close();
                setStatus("error");
              }
            }
            break;
          }

          // ── Key Exchange ──
          case "key-exchange": {
            // Receiver gets sender's public key → complete exchange + send ours
            if (!isInitiator && msg.sessionToken === sessionTokenRef.current) {
              completeKeyExchange(msg.publicKey);
            }
            break;
          }

          case "key-exchange-ack": {
            // Sender gets receiver's public key → complete exchange
            if (isInitiator && msg.sessionToken === sessionTokenRef.current) {
              completeKeyExchange(msg.publicKey);
            }
            break;
          }

          // ── File Transfer ──
          case "file-start": {
            const validated = validateFileMetadata(msg.meta);
            if (!validated) {
              setError(
                "Peer sent invalid file metadata — transfer blocked."
              );
              return;
            }
            if (!isSafeAllocation(validated.totalChunks)) {
              setError("File too large or chunk count exceeds limits.");
              return;
            }

            incomingMetaRef.current = validated;
            chunksRef.current = new Array(validated.totalChunks);
            plaintextHasherRef.current = [];
            receivedBytesRef.current = 0;
            startTimeRef.current = Date.now();
            setStatus("transferring");
            setProgress({
              fileName: sanitizeFilename(validated.name),
              fileSize: validated.size,
              transferred: 0,
              percentage: 0,
              speed: 0,
            });
            break;
          }

          case "file-chunk": {
            const meta = incomingMetaRef.current;
            if (!meta) return;

            const idx = validateChunkIndex(msg.index, meta.totalChunks);
            if (idx === null) return; // invalid index — silently drop

            const sharedKey = sharedKeyRef.current;

            // Decrypt chunk if E2EE is active
            const processChunk = async () => {
              let plaintext: ArrayBuffer;
              if (sharedKey) {
                try {
                  plaintext = await decryptChunk(sharedKey, msg.data);
                } catch {
                  setError("Decryption failed — data may be tampered.");
                  return;
                }
              } else {
                plaintext = msg.data;
              }

              chunksRef.current[idx] = plaintext;
              plaintextHasherRef.current.push(plaintext);
              receivedBytesRef.current += plaintext.byteLength;

              const elapsed =
                (Date.now() - startTimeRef.current) / 1000 || 1;
              const speed = receivedBytesRef.current / elapsed;
              const percentage = Math.round(
                (receivedBytesRef.current / meta.size) * 100
              );

              setProgress({
                fileName: sanitizeFilename(meta.name),
                fileSize: meta.size,
                transferred: receivedBytesRef.current,
                percentage: Math.min(percentage, 100),
                speed,
              });

              conn.send({ kind: "file-ack", index: idx });
            };

            processChunk();
            break;
          }

          case "file-end": {
            const meta = incomingMetaRef.current;
            if (!meta) return;

            const finalise = async () => {
              // Integrity check: compare SHA-256 of reassembled plaintext
              if (typeof msg.integrityHash === "string") {
                const allData = new Uint8Array(
                  chunksRef.current.reduce(
                    (sum, c) => sum + (c?.byteLength ?? 0),
                    0
                  )
                );
                let offset = 0;
                for (const chunk of chunksRef.current) {
                  if (chunk) {
                    allData.set(new Uint8Array(chunk), offset);
                    offset += chunk.byteLength;
                  }
                }
                const localHash = await sha256(allData.buffer);
                if (localHash !== msg.integrityHash) {
                  setError(
                    "Integrity check failed — file may have been tampered with."
                  );
                  setStatus("error");
                  return;
                }
              }

              const sanitizedName = sanitizeFilename(meta.name);
              const blob = chunksToBlob(chunksRef.current, meta.type);
              setIncomingFile({ blob, meta: { ...meta, name: sanitizedName } });
              downloadBlob(blob, sanitizedName);
              setStatus("completed");

              // Haptic feedback on mobile
              if (
                typeof navigator !== "undefined" &&
                "vibrate" in navigator
              ) {
                navigator.vibrate([100, 50, 100]);
              }
            };

            finalise();
            break;
          }

          default:
            break;
        }
      });

      conn.on("close", () => {
        setStatus("idle");
        cleanup();
      });

      conn.on("error", (err) => {
        setError(err.message ?? "Connection error");
        setStatus("error");
      });
    },
    [cleanup, performKeyExchange, completeKeyExchange]
  );

  // ---- Initialize Peer ----

  useEffect(() => {
    const id = generateSnapId();

    // Enforce WSS signaling (A02:2021)
    const peer = new Peer(id, {
      debug: 0,
      secure: true, // Force WSS
      config: {
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
        ],
      },
    });

    peerRef.current = peer;

    peer.on("open", (openId) => {
      setPeerId(openId);
      setStatus("waiting");
    });

    peer.on("connection", (conn) => {
      // Rate-limit incoming connections (A04:2021)
      if (!connLimiterRef.current.tryConsume()) {
        conn.close();
        return;
      }

      // Duplicate connection detection
      if (connTrackerRef.current.isDuplicate(conn.peer)) {
        conn.close();
        return;
      }
      connTrackerRef.current.record(conn.peer);

      // Validate peer ID format
      if (!isValidSnapId(conn.peer)) {
        conn.close();
        return;
      }

      wireConnection(conn, false);
    });

    peer.on("error", (err) => {
      setError(err.message ?? "Peer error");
      setStatus("error");
    });

    // Auto-disconnect on tab close (A07:2021 — short-lived sessions)
    const handleUnload = () => {
      peer.destroy();
    };
    window.addEventListener("beforeunload", handleUnload);

    return () => {
      window.removeEventListener("beforeunload", handleUnload);
      peer.destroy();
    };
  }, [wireConnection]);

  // ---- Connect to a remote peer ----

  const connectTo = useCallback(
    (remotePeerId: string) => {
      // Validate peer ID before connecting (A03:2021)
      if (!isValidSnapId(remotePeerId)) {
        setError("Invalid Snap ID format.");
        setStatus("error");
        return;
      }

      const peer = peerRef.current;
      if (!peer) return;
      setStatus("connecting");
      const conn = peer.connect(remotePeerId, { reliable: true });
      wireConnection(conn, true);
    },
    [wireConnection]
  );

  // ---- Send a file with E2EE + flow-controlled chunking ----

  const sendFile = useCallback(async (file: File) => {
    const conn = connRef.current;
    if (!conn || !conn.open) {
      setError("No active connection");
      return;
    }

    // Client-side file size guard (A04:2021)
    if (file.size > MAX_FILE_SIZE) {
      setError(`File too large. Maximum allowed: 2 GB.`);
      return;
    }

    const sharedKey = sharedKeyRef.current;
    const totalChunks = getTotalChunks(file.size);
    const meta: FileMetadata = {
      name: sanitizeFilename(file.name),
      size: file.size,
      type: file.type || "application/octet-stream",
      totalChunks,
    };

    // Signal start
    conn.send({ kind: "file-start", meta });
    setStatus("transferring");

    const startTime = Date.now();
    let sentBytes = 0;

    // Collect plaintext for integrity hash
    const plaintextBuffers: ArrayBuffer[] = [];

    for await (const { index, data } of fileToChunks(file)) {
      // Flow control
      await waitForDrain(conn);

      plaintextBuffers.push(data);

      // Encrypt chunk if E2EE is active
      let payload: ArrayBuffer;
      if (sharedKey) {
        payload = await encryptChunk(sharedKey, data);
      } else {
        payload = data;
      }

      conn.send({ kind: "file-chunk", index, data: payload });
      sentBytes += data.byteLength;

      const elapsed = (Date.now() - startTime) / 1000 || 1;
      const speed = sentBytes / elapsed;
      const percentage = Math.round((sentBytes / file.size) * 100);

      setProgress({
        fileName: meta.name,
        fileSize: file.size,
        transferred: sentBytes,
        percentage: Math.min(percentage, 100),
        speed,
      });
    }

    // Compute integrity hash over plaintext
    const allPlaintext = new Uint8Array(
      plaintextBuffers.reduce((sum, b) => sum + b.byteLength, 0)
    );
    let offset = 0;
    for (const buf of plaintextBuffers) {
      allPlaintext.set(new Uint8Array(buf), offset);
      offset += buf.byteLength;
    }
    const integrityHash = await sha256(allPlaintext.buffer);

    // Signal end with integrity hash
    conn.send({ kind: "file-end", integrityHash });
    setStatus("completed");

    // Haptic feedback
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([100, 50, 100]);
    }
  }, []);

  const clearIncoming = useCallback(() => {
    setIncomingFile(null);
  }, []);

  return {
    peerId,
    status,
    progress,
    sendFile,
    connectTo,
    disconnect,
    error,
    incomingFile,
    clearIncoming,
    incomingRequest,
    acceptConnection,
    rejectConnection,
    isEncrypted,
  };
}
