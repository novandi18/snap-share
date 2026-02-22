# SnapShare

Peer-to-peer encrypted file sharing in the browser. No server uploads, no sign-ups, no tracking. Files are sent directly between devices over WebRTC with end-to-end encryption.

## Features

- **Direct P2P Transfer** -- Files are sent directly between browsers using WebRTC data channels. No intermediate server ever touches your data.
- **End-to-End Encryption** -- Every session generates an ephemeral ECDH (P-256) key pair. A shared AES-256-GCM key is derived via HKDF, and each file chunk is encrypted with a unique 12-byte IV.
- **Zero-Knowledge Architecture** -- The signaling server (PeerJS) only facilitates peer discovery. It cannot inspect, log, or decrypt file contents.
- **Connection Approval** -- Receivers must explicitly accept incoming connection requests before any data channel is established.
- **Integrity Verification** -- A SHA-256 hash of the original file is computed and verified after transfer to detect tampering or corruption.
- **QR Code Sharing** -- Share your Snap ID instantly via QR code for quick mobile-to-desktop or cross-device transfers.
- **Streaming Chunks** -- Files are read and sent in 64 KB chunks using an async generator, so large files never need to be fully loaded into memory.
- **Security Hardened** -- Input sanitization against path traversal and injection, rate limiting on connections and messages, strict CSP headers, HSTS, and resource guards against memory-based DoS.

## How It Works

1. When you open SnapShare, a unique **Snap ID** (e.g. `SNAP-A3K9MZ`) is generated using `crypto.getRandomValues`.
2. Share the Snap ID or QR code with the other party.
3. The receiver enters the Snap ID and sends a **connection request**. The sender must approve it.
4. An **ECDH key exchange** is performed over the DTLS-encrypted data channel. Both peers derive a shared AES-256-GCM session key via HKDF.
5. The file is chunked (64 KB), encrypted per-chunk, and streamed directly to the peer. The receiver decrypts, reassembles, and verifies integrity via SHA-256.

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| P2P | PeerJS / WebRTC |
| Encryption | Web Crypto API (ECDH P-256, AES-256-GCM, HKDF, SHA-256) |
| Animation | Framer Motion |
| Icons | Lucide React |
| QR Code | qrcode.react |

## Project Structure

```
src/
  app/
    layout.tsx          # Root layout
    page.tsx            # Entry point (Suspense wrapper)
    globals.css         # Tailwind + custom styles
  components/
    SnapShareClient.tsx # Main client component (state machine UI)
    ShareCard.tsx       # QR code + Snap ID display
    DropZone.tsx        # Drag-and-drop file picker
    ProgressBar.tsx     # Transfer progress indicator
    StatusBadge.tsx     # Connection status display
  hooks/
    usePeer.ts          # Core peer logic (PeerJS, encryption, transfer)
  lib/
    crypto.ts           # ECDH key exchange, AES-256-GCM encrypt/decrypt
    chunking.ts         # File chunking, reassembly, formatting utils
    sanitize.ts         # Filename sanitization, metadata validation
    ratelimit.ts        # Token-bucket rate limiter, resource guards
    types.ts            # TypeScript types for messages & state
  proxy.ts              # Security middleware (CSP, HSTS, headers)
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm, yarn, pnpm, or bun

### Install

```bash
git clone https://github.com/novandi18/snap-share.git
cd snap-share
npm install
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
npm start
```

## Security Overview

SnapShare is built with a defence-in-depth approach aligned against common vulnerability classes:

| OWASP Category | Mitigation |
|---|---|
| A01 -- Broken Access Control | Connection approval gate, session tokens, Snap ID validation |
| A02 -- Cryptographic Failures | ECDH + HKDF + AES-256-GCM with per-chunk random IVs, SHA-256 integrity check |
| A03 -- Injection | Strict filename sanitization, path traversal protection, control character stripping |
| A04 -- Insecure Design | Token-bucket rate limiting, memory allocation guards, chunk count bounds |
| A05 -- Security Misconfiguration | Strict CSP, HSTS with preload, X-Frame-Options DENY, Permissions-Policy |

Files are encrypted before they leave the sender's browser. The signaling server relays only opaque WebRTC offers/answers and cannot access plaintext data at any point.

## Limitations

- Maximum file size: 2 GB (browser memory constraint)
- Requires both peers to be online simultaneously
- NAT traversal depends on STUN/TURN availability (uses Google STUN by default via PeerJS)
- Client-side rate limiting is a best-effort guard, not a substitute for server-side enforcement in production

## License

This project is open source. See the repository for license details.

---

Created by [Novandi Ramadhan](https://github.com/novandi18)
