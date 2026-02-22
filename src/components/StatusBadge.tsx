"use client";

import { motion } from "framer-motion";
import type { ConnectionStatus } from "@/lib/types";
import {
  Wifi,
  Loader2,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  KeyRound,
  UserCheck,
} from "lucide-react";

const statusConfig: Record<
  ConnectionStatus,
  { label: string; color: string; icon: React.ReactNode }
> = {
  idle: {
    label: "Initializing",
    color: "text-zinc-400",
    icon: <Clock className="w-4 h-4" />,
  },
  waiting: {
    label: "Waiting for peer",
    color: "text-yellow-400",
    icon: <Wifi className="w-4 h-4 animate-pulse-slow" />,
  },
  connecting: {
    label: "Connecting…",
    color: "text-blue-400",
    icon: <Loader2 className="w-4 h-4 animate-spin" />,
  },
  "awaiting-acceptance": {
    label: "Awaiting approval…",
    color: "text-amber-400",
    icon: <UserCheck className="w-4 h-4 animate-pulse-slow" />,
  },
  "pending-approval": {
    label: "Incoming request",
    color: "text-orange-400",
    icon: <ShieldCheck className="w-4 h-4 animate-pulse" />,
  },
  "key-exchange": {
    label: "Encrypting…",
    color: "text-cyan-400",
    icon: <KeyRound className="w-4 h-4 animate-spin" />,
  },
  connected: {
    label: "Secure connection",
    color: "text-emerald-400",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  transferring: {
    label: "Transferring (E2EE)",
    color: "text-indigo-400",
    icon: <ArrowUpDown className="w-4 h-4 animate-pulse" />,
  },
  completed: {
    label: "Completed",
    color: "text-green-400",
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  error: {
    label: "Error",
    color: "text-red-400",
    icon: <AlertCircle className="w-4 h-4" />,
  },
};

export default function StatusBadge({ status }: { status: ConnectionStatus }) {
  const cfg = statusConfig[status];

  return (
    <motion.div
      key={status}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-sm font-medium ${cfg.color}`}
    >
      {cfg.icon}
      {cfg.label}
    </motion.div>
  );
}
