"use client";

import { motion } from "framer-motion";
import type { TransferProgress } from "@/lib/types";
import { formatBytes, formatSpeed } from "@/lib/chunking";

export default function ProgressBar({
  progress,
}: {
  progress: TransferProgress | null;
}) {
  if (!progress) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full space-y-3"
    >
      <div className="flex items-center justify-between text-sm">
        <span className="text-zinc-300 truncate max-w-[60%]">
          {progress.fileName}
        </span>
        <span className="text-zinc-500 tabular-nums">
          {progress.percentage}%
        </span>
      </div>

      <div className="progress-track">
        <motion.div
          className="progress-fill"
          initial={{ width: 0 }}
          animate={{ width: `${progress.percentage}%` }}
          transition={{ ease: "easeOut", duration: 0.3 }}
        />
      </div>

      <div className="flex items-center justify-between text-xs text-zinc-500">
        <span>
          {formatBytes(progress.transferred)} / {formatBytes(progress.fileSize)}
        </span>
        <span>{formatSpeed(progress.speed)}</span>
      </div>
    </motion.div>
  );
}
