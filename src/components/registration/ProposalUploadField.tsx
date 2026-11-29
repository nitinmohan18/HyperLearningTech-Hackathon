"use client";

import { useRef, useState } from "react";
import {
  Upload,
  FileText,
  CheckCircle2,
  RefreshCw,
  Trash2,
  ArrowRight,
  Loader2,
} from "lucide-react";

interface ProposalUploadFieldProps {
  fileInfo: {
    originalName: string;
    sizeBytes: number;
    pageCount?: number;
  } | null;
  error?: string;
  uploadProgress: number | null;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
  onRemoveFile: () => void;
  onSkip: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProposalUploadField({
  fileInfo,
  error,
  uploadProgress,
  disabled = false,
  onSelectFile,
  onRemoveFile,
  onSkip,
}: ProposalUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const openPicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onSelectFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const isUploading = uploadProgress !== null && uploadProgress < 100;

  return (
    <div>
      <label
        htmlFor="proposalPdf"
        className="block font-mono text-xs uppercase tracking-wider text-[#8e7a68]"
      >
        Project Proposal — PPTX / PDF (Optional)
      </label>

      <input
        ref={inputRef}
        id="proposalPdf"
        type="file"
        accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        onChange={handleInputChange}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "proposalPdf-error" : "proposalPdf-hint"}
        className="sr-only"
      />

      {!fileInfo ? (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label="Upload project proposal PPTX or PDF file"
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`group mt-2.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-9 text-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c89f6d]/60 ${
            error
              ? "border-red-500/70 bg-red-950/15 hover:border-red-400"
              : isDragging
                ? "border-[#e0b885] bg-[#241911]/85 shadow-[0_0_24px_rgba(200,159,109,0.12)]"
                : "border-sand-border/35 bg-[#140e0a]/65 hover:border-[#c89f6d]/65 hover:bg-[#1a120d]/80"
          } ${disabled ? "pointer-events-none opacity-60" : ""}`}
        >
          <div className="grid h-12 w-12 place-items-center rounded-2xl border border-sand-border/25 bg-[#1c140d] text-[#c89f6d] shadow-sm transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:border-[#c89f6d]/50 group-hover:text-[#ffd89b]">
            <Upload size={20} />
          </div>

          <p className="mt-4 font-serif text-lg font-normal text-[#f0eae1]">
            {isDragging ? "Drop your proposal file here" : "Drag & drop your proposal deck, or browse"}
          </p>
          <p id="proposalPdf-hint" className="mt-1.5 font-mono text-[11px] text-[#9e8e7c]">
            Supported formats: <span className="text-[#e0b885]">.PPTX</span> or{" "}
            <span className="text-[#e0b885]">.PDF</span> · Max 7 slides/pages · Max 5 MB
          </p>

          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-sand-border/30 bg-[#1c140d] px-4 py-1.5 font-mono text-[11px] font-medium text-[#f0eae1] transition-colors group-hover:border-[#c89f6d]/60 group-hover:text-[#ffd89b]">
            Choose File
          </span>
        </div>
      ) : (
        <div
          className={`mt-2.5 rounded-2xl border bg-[#16100c]/85 p-4 sm:p-5 transition-colors ${
            error ? "border-red-500/70" : "border-emerald-500/35"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-emerald-500/30 bg-emerald-950/30 text-emerald-300">
                {isUploading ? (
                  <Loader2 size={18} className="animate-spin text-[#c89f6d]" />
                ) : (
                  <FileText size={18} />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-mono text-xs sm:text-sm font-semibold text-[#f0eae1]">
                  {fileInfo.originalName}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#9e8e7c]">
                  <span>{formatFileSize(fileInfo.sizeBytes)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <CheckCircle2 size={12} />
                    {uploadProgress === null
                      ? "Attached locally (uploads on submit)"
                      : uploadProgress < 100
                        ? `Uploading... ${uploadProgress}%`
                        : "Uploaded"}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={openPicker}
                disabled={disabled}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-sand-border/30 bg-[#1f1610] px-3 font-mono text-[11px] text-[#f0eae1] transition-colors hover:border-[#c89f6d]/60 hover:text-[#ffd89b] disabled:opacity-50"
              >
                <RefreshCw size={12} />
                Replace
              </button>
              <button
                type="button"
                onClick={() => {
                  if (inputRef.current) inputRef.current.value = "";
                  onRemoveFile();
                }}
                disabled={disabled}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-red-500/25 bg-red-950/20 px-3 font-mono text-[11px] text-red-300 transition-colors hover:border-red-400/50 hover:bg-red-950/40 disabled:opacity-50"
              >
                <Trash2 size={12} />
                Remove
              </button>
            </div>
          </div>

          {/* Upload Progress Bar */}
          <div className="mt-3.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sand-border/20">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  uploadProgress !== null && uploadProgress < 100
                    ? "bg-[#c89f6d]"
                    : "bg-emerald-400/80"
                }`}
                style={{ width: `${uploadProgress ?? 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {error && (
        <p id="proposalPdf-error" role="alert" className="mt-2 text-xs text-red-400">
          {error}
        </p>
      )}

      {!fileInfo && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sand-border/15 bg-[#140e0a]/50 px-4 py-3">
          <p className="text-xs text-[#9e8e7c]">
            Proposal submission is optional right now. You can proceed without uploading.
          </p>
          <button
            type="button"
            onClick={onSkip}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#e0b885] underline decoration-[#e0b885]/40 underline-offset-4 transition-colors hover:text-white disabled:opacity-50"
          >
            <span>Skip for Now</span>
            <ArrowRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
