"use client";

import { QRCodeSVG } from "qrcode.react";
import { Copy, Check, QrCode } from "lucide-react";
import { useState, useCallback } from "react";
import { motion } from "framer-motion";

interface ShareCardProps {
  peerId: string;
}

export default function ShareCard({ peerId }: ShareCardProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}?join=${peerId}`
      : "";

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const input = document.createElement("input");
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [shareUrl]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 }}
      className="glass p-6 flex flex-col items-center gap-5"
    >
      <div className="flex items-center gap-2 text-sm font-medium text-zinc-300">
        <QrCode className="w-4 h-4 text-indigo-400" />
        Share this with your peer
      </div>

      {/* QR Code */}
      <div className="qr-wrapper p-3 bg-white rounded-xl">
        <QRCodeSVG
          value={shareUrl}
          size={160}
          bgColor="#ffffff"
          fgColor="#0a0a0f"
          level="M"
        />
      </div>

      {/* Snap ID */}
      <div className="flex items-center gap-2">
        <code className="text-lg font-mono font-bold tracking-widest text-indigo-400">
          {peerId}
        </code>
      </div>

      {/* Copy Link */}
      <button
        onClick={handleCopy}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium
                   bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300
                   border border-indigo-500/20 transition-all duration-200
                   hover:border-indigo-500/40 active:scale-95"
      >
        {copied ? (
          <>
            <Check className="w-4 h-4" />
            Copied!
          </>
        ) : (
          <>
            <Copy className="w-4 h-4" />
            Copy Link
          </>
        )}
      </button>

      <p className="text-xs text-zinc-600 text-center max-w-[200px]">
        Or share the Snap ID manually
      </p>
    </motion.div>
  );
}
