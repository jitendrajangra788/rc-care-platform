"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, FileText, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { fileAccept, readAsDataUrl } from "@/components/marketing/PublicForm";

export type CapturedDoc = {
  label: string;
  name: string;
  dataUrl: string;
  sizeKb: number;
  isImage: boolean;
};

type Props = {
  label: string;
  hint?: string;
  required?: boolean;
  accept?: string;
  facingMode?: "user" | "environment";
  value: CapturedDoc | null;
  onChange: (doc: CapturedDoc | null) => void;
};

export function DocumentCaptureField({
  label,
  hint,
  required = false,
  accept = fileAccept,
  facingMode = "environment",
  value,
  onChange,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const mobileCamRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [camOpen, setCamOpen] = useState(false);
  const [camError, setCamError] = useState("");
  const [facing, setFacing] = useState<"user" | "environment">(facingMode);
  const [localError, setLocalError] = useState("");

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  useEffect(() => {
    if (!camOpen) {
      stopStream();
      return;
    }
    let cancelled = false;
    async function start() {
      setCamError("");
      stopStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamOpen(false);
        mobileCamRef.current?.click();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCamError("Camera permission denied or camera not found. You can upload a file instead.");
      }
    }
    void start();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [camOpen, facing]);

  async function handleFile(file: File | undefined) {
    setLocalError("");
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setLocalError("File must be 2 MB or smaller.");
      return;
    }
    try {
      const dataUrl = await readAsDataUrl(file);
      onChange({
        label,
        name: file.name,
        dataUrl,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
        isImage: file.type.startsWith("image/"),
      });
    } catch {
      setLocalError("Could not read the selected file.");
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const maxW = 1280;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    if (approxBytes > 2 * 1024 * 1024) {
      setCamError("Captured image is too large. Please try again.");
      return;
    }
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    onChange({
      label,
      name: `${slug}-${Date.now()}.jpg`,
      dataUrl,
      sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
      isImage: true,
    });
    setCamOpen(false);
  }

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[#F9FBFC] p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[#10263B]">
            {label} {required ? <span className="text-danger">*</span> : null}
          </p>
          {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
        </div>
        {value ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DDF5EC] px-2 py-0.5 text-[11px] font-semibold text-[#087F8C]">
            <CheckCircle2 className="h-3 w-3" /> Ready
          </span>
        ) : null}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={mobileCamRef}
        type="file"
        accept="image/*"
        capture={facingMode}
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {value ? (
        <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-[var(--line)] bg-white p-2">
          {value.isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value.dataUrl}
              alt={value.label}
              className="h-14 w-14 shrink-0 rounded-lg border border-[var(--line)] object-cover"
            />
          ) : (
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-[#E9F4F6] text-[#087F8C]">
              <FileText className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#10263B]">{value.name}</p>
            <p className="text-[11px] text-muted">{value.sizeKb} KB</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white px-2 py-1 text-[11px] font-semibold text-[#10263B] hover:bg-[#F4F7FA]"
              >
                <Upload className="h-3 w-3" /> Change
              </button>
              <button
                type="button"
                onClick={() => setCamOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white px-2 py-1 text-[11px] font-semibold text-[#087F8C] hover:bg-[#E9F4F6]"
              >
                <Camera className="h-3 w-3" /> Retake
              </button>
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex items-center gap-1 rounded-md border border-danger/25 bg-white px-2 py-1 text-[11px] font-semibold text-danger hover:bg-[#FFF5F5]"
              >
                <Trash2 className="h-3 w-3" /> Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#087F8C]/40 bg-white px-3 py-2.5 text-xs font-semibold text-[#10263B] transition hover:border-[#087F8C] hover:bg-[#F0F9FA]"
          >
            <Upload className="h-4 w-4 text-[#087F8C]" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setCamOpen(true)}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#087F8C]/30 bg-[#087F8C] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#066974]"
          >
            <Camera className="h-4 w-4" />
            Open Camera
          </button>
        </div>
      )}

      {localError ? <p className="mt-1.5 text-xs font-medium text-danger">{localError}</p> : null}

      {camOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Capture ${label}`}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <p className="text-sm font-semibold text-[#10263B]">Camera · {label}</p>
              <button
                type="button"
                onClick={() => setCamOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-[#F4F7FA] text-[#10263B]"
                aria-label="Close camera"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative bg-black">
              {camError ? (
                <div className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center text-white">
                  <p className="text-sm">{camError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCamOpen(false);
                      fileRef.current?.click();
                    }}
                    className="rounded-lg bg-[#087F8C] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Upload from device
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="max-h-[60vh] w-full object-cover"
                />
              )}
            </div>
            {!camError ? (
              <div className="flex items-center justify-between gap-2 bg-[#F7FAF9] px-4 py-3">
                <button
                  type="button"
                  onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[#10263B]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Flip
                </button>
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#087F8C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066974]"
                >
                  <Camera className="h-4 w-4" /> Capture Photo
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
