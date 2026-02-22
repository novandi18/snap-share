"use client";

import { useCallback, useState, useRef } from "react";
import { motion } from "framer-motion";
import { Upload, FileIcon } from "lucide-react";
import { formatBytes } from "@/lib/chunking";

interface DropZoneProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
}

export default function DropZone({ onFileSelected, disabled }: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragIn = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragOut = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (disabled) return;

      const file = e.dataTransfer.files?.[0];
      if (file) {
        setSelectedFile(file);
        onFileSelected(file);
      }
    },
    [disabled, onFileSelected]
  );

  const handleClick = () => {
    if (!disabled) inputRef.current?.click();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      onFileSelected(file);
    }
  };

  return (
    <motion.div
      whileHover={{ scale: disabled ? 1 : 1.01 }}
      whileTap={{ scale: disabled ? 1 : 0.99 }}
      onDragEnter={handleDragIn}
      onDragLeave={handleDragOut}
      onDragOver={handleDrag}
      onDrop={handleDrop}
      onClick={handleClick}
      className={`
        relative w-full p-8 rounded-2xl border-2 border-dashed
        transition-colors duration-200 cursor-pointer
        flex flex-col items-center justify-center gap-3
        min-h-[180px]
        ${
          isDragging
            ? "drop-zone-active border-indigo-500"
            : "border-white/10 hover:border-white/20"
        }
        ${disabled ? "opacity-40 pointer-events-none" : ""}
      `}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={handleChange}
        disabled={disabled}
      />

      {selectedFile ? (
        <>
          <FileIcon className="w-8 h-8 text-indigo-400" />
          <p className="text-sm text-zinc-300 text-center truncate max-w-full">
            {selectedFile.name}
          </p>
          <p className="text-xs text-zinc-500">
            {formatBytes(selectedFile.size)}
          </p>
        </>
      ) : (
        <>
          <Upload className="w-8 h-8 text-zinc-500" />
          <p className="text-sm text-zinc-400 text-center">
            Drop a file here or <span className="text-indigo-400 underline">browse</span>
          </p>
          <p className="text-xs text-zinc-600">Any file type supported</p>
        </>
      )}
    </motion.div>
  );
}
