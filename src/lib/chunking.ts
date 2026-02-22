/**
 * File chunking utilities for reliable P2P transfer.
 *
 * Chunk size is kept at 64 KB — a sweet-spot for WebRTC data channels
 * that avoids overwhelming the SCTP buffer while keeping throughput high.
 */

const CHUNK_SIZE = 64 * 1024; // 64 KB

/**
 * Reads a File in sequential chunks and yields { index, data } tuples.
 * Uses a streaming approach so we never hold the whole file in memory.
 */
export async function* fileToChunks(
  file: File
): AsyncGenerator<{ index: number; data: ArrayBuffer }> {
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    const slice = file.slice(start, end);
    const buffer = await slice.arrayBuffer();
    yield { index: i, data: buffer };
  }
}

/**
 * Returns total number of chunks for a given file size.
 */
export function getTotalChunks(fileSize: number): number {
  return Math.ceil(fileSize / CHUNK_SIZE);
}

/**
 * Reassembles received chunks into a downloadable Blob.
 */
export function chunksToBlob(
  chunks: ArrayBuffer[],
  mimeType: string
): Blob {
  return new Blob(chunks, { type: mimeType });
}

/**
 * Triggers a browser download for the given Blob.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  // Clean up
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

/**
 * Human-readable file size.
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`;
}

/**
 * Human-readable transfer speed.
 */
export function formatSpeed(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`;
}

export { CHUNK_SIZE };
