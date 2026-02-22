"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Link2,
  ArrowRight,
  RotateCcw,
  Download,
  Lock,
  ShieldCheck,
  ShieldX,
  KeyRound,
  Info,
  X,
  Shield,
  Zap,
  ServerOff,
  Eye,
  Github,
} from "lucide-react";

import { usePeer } from "@/hooks/usePeer";
import StatusBadge from "@/components/StatusBadge";
import ShareCard from "@/components/ShareCard";
import DropZone from "@/components/DropZone";
import ProgressBar from "@/components/ProgressBar";
import { formatBytes } from "@/lib/chunking";
import { isValidSnapId, sanitizeFilename } from "@/lib/sanitize";

export default function SnapShareClient() {
  const searchParams = useSearchParams();
  const joinId = searchParams.get("join");

  const {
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
  } = usePeer();

  const [manualId, setManualId] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [idError, setIdError] = useState<string | null>(null);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const hasJoined = useRef(false);

  // Auto-connect if ?join=SNAP-XXXXXX is in the URL (validate first)
  useEffect(() => {
    if (joinId && peerId && !hasJoined.current) {
      if (isValidSnapId(joinId)) {
        hasJoined.current = true;
        connectTo(joinId);
      }
    }
  }, [joinId, peerId, connectTo]);

  const handleManualConnect = useCallback(() => {
    const id = manualId.trim().toUpperCase();
    if (!isValidSnapId(id)) {
      setIdError("Invalid format. Expected: SNAP-XXXXXX");
      return;
    }
    setIdError(null);
    connectTo(id);
  }, [manualId, connectTo]);

  const handleSend = useCallback(async () => {
    if (!selectedFile || isSending) return;
    setIsSending(true);
    try {
      await sendFile(selectedFile);
    } catch {
      // error state handled in hook
    } finally {
      setIsSending(false);
    }
  }, [selectedFile, isSending, sendFile]);

  const handleReset = useCallback(() => {
    disconnect();
    setSelectedFile(null);
    setIsSending(false);
    setManualId("");
    setIdError(null);
    hasJoined.current = false;
    clearIncoming();
    window.location.href = window.location.origin;
  }, [disconnect, clearIncoming]);

  // ---- Derived states ----

  const isConnected =
    status === "connected" ||
    status === "transferring" ||
    status === "completed";

  const isHandshaking =
    status === "awaiting-acceptance" ||
    status === "pending-approval" ||
    status === "key-exchange";

  return (
    <div className="relative min-h-dvh flex flex-col items-center px-4 py-8 sm:py-12">
      {/* Background orbs */}
      <div className="orb orb-1" />
      <div className="orb orb-2" />

      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 text-center mb-8 sm:mb-12"
      >
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
          <span className="text-indigo-400">Snap</span>Share
        </h1>
        <p className="mt-2 text-sm text-zinc-500 max-w-sm mx-auto">
          Peer-to-peer file sharing. No server. No sign-up. Just vibes.
        </p>

        <button
          onClick={() => setShowHowItWorks(true)}
          className="mt-4 inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
          How it works
        </button>
      </motion.header>

      {/* How It Works Modal */}
      <AnimatePresence>
        {showHowItWorks && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center px-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowHowItWorks(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative z-10 w-full max-w-lg glass p-6 sm:p-8 overflow-y-auto max-h-[85vh]"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold text-zinc-200">How it works</h2>
                <button
                  onClick={() => setShowHowItWorks(false)}
                  className="p-1 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-white/5 transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-5">
                <div className="flex gap-3">
                  <div className="shrink-0 w-8 h-8 rounded-lg bg-indigo-500/15 flex items-center justify-center">
                    <Link2 className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-zinc-300">1. Get a Snap ID</h3>
                    <p className="text-xs text-zinc-500 mt-1">
                      When you open SnapShare, a unique Snap ID is generated. Share this ID or the QR code with the person you want to connect with.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="shrink-0 w-8 h-8 rounded-lg bg-indigo-500/15 flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-zinc-300">2. Establish a secure connection</h3>
                    <p className="text-xs text-zinc-500 mt-1">
                      The receiver enters the Snap ID to request a connection. The sender must approve it. An ECDH key exchange then creates a shared AES-256-GCM encryption key.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="shrink-0 w-8 h-8 rounded-lg bg-indigo-500/15 flex items-center justify-center">
                    <Send className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-zinc-300">3. Send files directly</h3>
                    <p className="text-xs text-zinc-500 mt-1">
                      Files are encrypted, chunked, and sent directly between browsers via WebRTC. No server ever sees your data.
                    </p>
                  </div>
                </div>

                <div className="border-t border-white/5 pt-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <Shield className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-zinc-500">
                      <span className="text-zinc-400 font-medium">End-to-End Encrypted</span> — AES-256-GCM ensures only sender and receiver can read the data.
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <ServerOff className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-zinc-500">
                      <span className="text-zinc-400 font-medium">Zero-Knowledge Server</span> — The signaling server only helps peers find each other. It never sees your files.
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Zap className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-zinc-500">
                      <span className="text-zinc-400 font-medium">WebRTC + DTLS-SRTP</span> — Peer-to-peer transport with built-in transport layer encryption.
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Eye className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-zinc-500">
                      <span className="text-zinc-400 font-medium">No tracking, no logs</span> — Your files never leave your device through any server.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Status + encryption indicator */}
      <div className="relative z-10 mb-6 flex flex-col items-center gap-2">
        <StatusBadge status={status} />
        {isEncrypted && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="inline-flex items-center gap-1.5 text-xs text-emerald-400"
          >
            <Lock className="w-3 h-3" />
            E2EE Active — AES-256-GCM
          </motion.div>
        )}
      </div>

      {/* Error */}
      <AnimatePresence>
        {(error || idError) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="relative z-10 mb-4 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center max-w-md"
          >
            {error || idError}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main content — Bento grid */}
      <div className="relative z-10 w-full max-w-2xl">
        <AnimatePresence mode="wait">
          {/* ----- STATE: Waiting for connection ----- */}
          {!isConnected && !isHandshaking && status !== "error" && (
            <motion.div
              key="waiting"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {/* QR / Share card */}
              {peerId && <ShareCard peerId={peerId} />}

              {/* Manual join card */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="glass p-6 flex flex-col gap-4"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-zinc-300">
                  <Link2 className="w-4 h-4 text-indigo-400" />
                  Join with Snap ID
                </div>

                <p className="text-xs text-zinc-500">
                  Enter a Snap ID shared by the sender to establish a secure P2P
                  connection.
                </p>

                <input
                  type="text"
                  placeholder="SNAP-XXXXXX"
                  value={manualId}
                  onChange={(e) => {
                    setManualId(e.target.value);
                    setIdError(null);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleManualConnect()}
                  maxLength={11}
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10
                             text-sm font-mono tracking-wider text-center
                             placeholder:text-zinc-600
                             focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20
                             transition-all"
                />

                <button
                  onClick={handleManualConnect}
                  disabled={!manualId.trim()}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium
                             bg-indigo-600 hover:bg-indigo-500 text-white
                             disabled:opacity-30 disabled:cursor-not-allowed
                             transition-all duration-200 active:scale-95"
                >
                  Connect
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.div>
            </motion.div>
          )}

          {/* ----- STATE: Handshaking (awaiting / pending / key-exchange) ----- */}
          {isHandshaking && (
            <motion.div
              key="handshake"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 gap-4 max-w-md mx-auto"
            >
              {/* Awaiting acceptance (sender side) */}
              {status === "awaiting-acceptance" && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="glass p-8 flex flex-col items-center gap-4 text-center"
                >
                  <KeyRound className="w-10 h-10 text-amber-400 animate-pulse" />
                  <h2 className="text-lg font-semibold text-zinc-200">
                    Connection Request Sent
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Waiting for the receiver to accept your connection. They must
                    explicitly approve before any data is exchanged.
                  </p>
                  <button
                    onClick={handleReset}
                    className="mt-2 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    Cancel
                  </button>
                </motion.div>
              )}

              {/* Pending approval (receiver side) */}
              {status === "pending-approval" && incomingRequest && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="glass p-8 flex flex-col items-center gap-4 text-center"
                >
                  <ShieldCheck className="w-10 h-10 text-orange-400" />
                  <h2 className="text-lg font-semibold text-zinc-200">
                    Incoming Connection
                  </h2>
                  <p className="text-sm text-zinc-400">
                    <span className="font-mono text-indigo-400">
                      {incomingRequest.peerId}
                    </span>{" "}
                    wants to connect. Accept to establish an encrypted channel.
                  </p>

                  <div className="flex gap-3 mt-2">
                    <button
                      onClick={acceptConnection}
                      className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium
                                 bg-emerald-600 hover:bg-emerald-500 text-white
                                 transition-all duration-200 active:scale-95"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Accept
                    </button>
                    <button
                      onClick={rejectConnection}
                      className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium
                                 bg-red-600/20 hover:bg-red-600/30 text-red-300
                                 border border-red-500/20 hover:border-red-500/40
                                 transition-all duration-200 active:scale-95"
                    >
                      <ShieldX className="w-4 h-4" />
                      Reject
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Key exchange in progress */}
              {status === "key-exchange" && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="glass p-8 flex flex-col items-center gap-4 text-center"
                >
                  <Lock className="w-10 h-10 text-cyan-400 animate-pulse" />
                  <h2 className="text-lg font-semibold text-zinc-200">
                    Establishing Encryption
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Performing ECDH key exchange and deriving AES-256-GCM
                    session key…
                  </p>
                </motion.div>
              )}
            </motion.div>
          )}

          {/* ----- STATE: Connected / Transferring / Completed ----- */}
          {isConnected && (
            <motion.div
              key="connected"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 gap-4"
            >
              {/* Send file card */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass p-6 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium text-zinc-300">
                    <Send className="w-4 h-4 text-indigo-400" />
                    Send a file
                  </div>
                  {isEncrypted && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400/70 bg-emerald-500/10 px-2 py-1 rounded-full">
                      <Lock className="w-3 h-3" />
                      E2EE
                    </span>
                  )}
                </div>

                <DropZone
                  onFileSelected={setSelectedFile}
                  disabled={isSending || status === "completed"}
                />

                {selectedFile && status === "connected" && (
                  <motion.button
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    onClick={handleSend}
                    disabled={isSending}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium
                               bg-indigo-600 hover:bg-indigo-500 text-white
                               disabled:opacity-50 disabled:cursor-not-allowed
                               transition-all duration-200 active:scale-95"
                  >
                    <Send className="w-4 h-4" />
                    Send {sanitizeFilename(selectedFile.name)} (
                    {formatBytes(selectedFile.size)})
                  </motion.button>
                )}

                {/* Progress */}
                {(status === "transferring" || status === "completed") &&
                  progress && <ProgressBar progress={progress} />}

                {/* Completed state */}
                <AnimatePresence>
                  {status === "completed" && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-col items-center gap-3 py-4"
                    >
                      <div className="flex items-center gap-2 text-green-400 text-sm font-medium">
                        <ShieldCheck className="w-4 h-4" />
                        Transfer complete — integrity verified
                      </div>

                      {incomingFile && (
                        <button
                          onClick={() => {
                            const safeName = sanitizeFilename(
                              incomingFile.meta.name
                            );
                            const url = URL.createObjectURL(incomingFile.blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = safeName;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium
                                     bg-emerald-600/20 text-emerald-300
                                     border border-emerald-500/20 hover:border-emerald-500/40
                                     transition-all active:scale-95"
                        >
                          <Download className="w-4 h-4" />
                          Download Again
                        </button>
                      )}

                      <button
                        onClick={handleReset}
                        className="flex items-center gap-2 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Start New Transfer
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </motion.div>
          )}

          {/* ----- STATE: Error ----- */}
          {status === "error" && (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center gap-4"
            >
              <button
                onClick={handleReset}
                className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium
                           bg-indigo-600 hover:bg-indigo-500 text-white
                           transition-all active:scale-95"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="relative z-10 mt-auto pt-12 pb-4 text-center text-xs text-zinc-600 space-y-2"
      >
        <p>Your files never leave your device — signaling server cannot inspect data</p>
        <p className="flex items-center justify-center gap-1.5">
          Created by{" "}
          <a
            href="https://github.com/novandi18/snap-share"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <Github className="w-3.5 h-3.5" />
            Novandi Ramadhan
          </a>
        </p>
      </motion.footer>
    </div>
  );
}
