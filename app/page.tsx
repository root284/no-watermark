"use client";

import { useCallback, useRef, useState, useEffect } from "react";

const MAX_BATCH = Number(process.env.NEXT_PUBLIC_MAX_BATCH ?? "10");
const CONCURRENCY = 3;
const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];

type Status = "pending" | "processing" | "done" | "error";

interface Item {
  id: string;
  file: File;
  originalUrl: string;
  status: Status;
  resultUrl?: string;
  error?: string;
  maskDataUrl?: string; // user-drawn mask
}

let counter = 0;
const newId = () => `${Date.now()}-${counter++}`;

// ── Marking modal ────────────────────────────────────────────────────────────

function MarkingModal({
  item,
  onConfirm,
  onCancel,
}: {
  item: Item;
  onConfirm: (maskDataUrl: string) => void;
  onCancel: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [brushSize, setBrushSize] = useState(10);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete) { setReady(true); return; }
    img.onload = () => setReady(true);
  }, []);

  const getPos = (e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const src = "touches" in e ? e.touches[0] : e;
    return {
      x: (src.clientX - rect.left) * scaleX,
      y: (src.clientY - rect.top) * scaleY,
    };
  };

  const paint = (e: React.MouseEvent | React.TouchEvent) => {
    if (!drawing) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const rect = canvas.getBoundingClientRect();
    const { x, y } = getPos(e, canvas);
    // brushSize is in screen pixels → convert to canvas pixels
    const radius = brushSize * (canvas.width / rect.width);
    ctx.fillStyle = "rgba(220, 30, 30, 0.9)";
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  const clear = () => {
    const canvas = canvasRef.current!;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
  };

  const confirm = () => {
    const src = canvasRef.current!;
    const { width, height } = src;
    const id = src.getContext("2d")!.getImageData(0, 0, width, height);

    // Find bounding box of painted pixels
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (id.data[(y * width + x) * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;

    if (maxX >= 0) {
      // Expand bounding box with ~1.5% padding for context
      const padX = Math.round(width * 0.015);
      const padY = Math.round(height * 0.015);
      const x0 = Math.max(0, minX - padX);
      const y0 = Math.max(0, minY - padY);
      const x1 = Math.min(width - 1, maxX + padX);
      const y1 = Math.min(height - 1, maxY + padY);

      // Send a clean rectangle — Gemini reliably treats rect blocks as
      // annotation areas; irregular brush strokes get misread as content.
      const outCtx = out.getContext("2d")!;
      outCtx.fillStyle = "rgba(220, 30, 30, 0.47)";
      outCtx.fillRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }

    onConfirm(out.toDataURL("image/png"));
  };

  const img = imgRef.current;
  const canvasW = img ? img.naturalWidth : 1;
  const canvasH = img ? img.naturalHeight : 1;

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="modal">
        <div className="modal-header">
          <span>워터마크 위치 마킹 — 브러시로 칠하세요</span>
          <button className="btn-ghost btn-small" onClick={onCancel}>✕</button>
        </div>

        <div className="canvas-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={imgRef} src={item.originalUrl} alt="" className="canvas-img" onLoad={() => setReady(true)} />
          {ready && (
            <canvas
              ref={canvasRef}
              width={canvasW}
              height={canvasH}
              className="canvas-overlay"
              onMouseDown={(e) => { setDrawing(true); paint(e); }}
              onMouseMove={paint}
              onMouseUp={() => setDrawing(false)}
              onMouseLeave={() => setDrawing(false)}
              onTouchStart={(e) => { e.preventDefault(); setDrawing(true); paint(e); }}
              onTouchMove={(e) => { e.preventDefault(); paint(e); }}
              onTouchEnd={() => setDrawing(false)}
            />
          )}
        </div>

        <div className="modal-footer">
          <label className="brush-label">
            브러시 크기
            <input
              type="range" min={5} max={60} value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
            />
            <span>{brushSize}px</span>
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn-ghost btn-small" onClick={clear}>초기화</button>
            <button className="btn-primary btn-small" onClick={confirm}>완료</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [memo, setMemo] = useState("");
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const [markingItem, setMarkingItem] = useState<Item | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((files: FileList | File[]) => {
    const accepted = Array.from(files).filter((f) => ACCEPTED.includes(f.type));
    if (!accepted.length) return;
    setItems((prev) => {
      const room = Math.max(0, MAX_BATCH - prev.length);
      return [
        ...prev,
        ...accepted.slice(0, room).map((file) => ({
          id: newId(),
          file,
          originalUrl: URL.createObjectURL(file),
          status: "pending" as Status,
        })),
      ];
    });
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
  };

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  async function processOne(item: Item, memoText: string) {
    update(item.id, { status: "processing", error: undefined });
    try {
      const form = new FormData();
      form.append("image", item.file);
      form.append("memo", memoText);

      // Include user-drawn mask if available
      if (item.maskDataUrl) {
        const blob = await fetch(item.maskDataUrl).then((r) => r.blob());
        form.append("mask", blob, "mask.png");
      }

      const headers: Record<string, string> = {};
      const pw = localStorage.getItem("app_password");
      if (pw) headers["x-app-password"] = pw;

      let res = await fetch("/api/remove", { method: "POST", body: form, headers });

      if (res.status === 401) {
        const entered = window.prompt("접근 비밀번호를 입력하세요");
        if (entered) {
          localStorage.setItem("app_password", entered);
          res = await fetch("/api/remove", {
            method: "POST", body: form,
            headers: { "x-app-password": entered },
          });
        }
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: `오류 (${res.status})` }));
        throw new Error(data.error ?? `오류 (${res.status})`);
      }

      const blob = await res.blob();
      update(item.id, { status: "done", resultUrl: URL.createObjectURL(blob) });
    } catch (e) {
      update(item.id, { status: "error", error: e instanceof Error ? e.message : "실패" });
    }
  }

  async function runQueue(targets: Item[]) {
    setRunning(true);
    const queue = [...targets];
    const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      while (queue.length) await processOne(queue.shift()!, memo);
    });
    await Promise.all(workers);
    setRunning(false);
  }

  const removeWatermarks = () => {
    const targets = items.filter((it) => it.status === "pending" || it.status === "error");
    if (targets.length) runQueue(targets);
  };

  const reset = () => {
    items.forEach((it) => {
      URL.revokeObjectURL(it.originalUrl);
      if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
    });
    setItems([]);
    setMemo("");
  };

  const downloadName = (file: File) => {
    const dot = file.name.lastIndexOf(".");
    return `${dot > 0 ? file.name.slice(0, dot) : file.name}-nowatermark.png`;
  };

  const hasWork = items.some((it) => it.status === "pending" || it.status === "error");
  const statusLabel: Record<Status, string> = {
    pending: "대기", processing: "처리중", done: "완료", error: "실패",
  };

  return (
    <main className="wrap">
      <h1>워터마크 제거</h1>
      <p className="subtitle">
        본인 소유 이미지의 워터마크 제거용입니다. 권리 없는 타인의 워터마크 제거에는 사용하지 마세요.
      </p>

      <div
        className={`dropzone${dragging ? " dragging" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <div className="big">이미지를 여기로 드래그하거나 클릭해서 선택</div>
        <div className="small">PNG · JPG · WEBP · 한 번에 최대 {MAX_BATCH}장</div>
        <input
          ref={inputRef} type="file" accept={ACCEPTED.join(",")} multiple hidden
          onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }}
        />
      </div>

      <textarea
        className="memo"
        placeholder="메모 (선택): 특이사항이나 요청을 적으면 참고합니다."
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
      />

      <div className="actions">
        <button className="btn-primary" onClick={removeWatermarks} disabled={running || !hasWork}>
          {running ? "처리 중…" : "워터마크 제거"}
        </button>
        {items.length > 0 && (
          <button className="btn-ghost" onClick={reset} disabled={running}>초기화</button>
        )}
      </div>

      {items.length > 0 && (
        <div className="grid">
          {items.map((it) => (
            <div className="card" key={it.id}>
              <div className="imgwrap">
                {it.status === "processing" ? (
                  <div className="spinner" />
                ) : (
                  <img src={it.resultUrl ?? it.originalUrl} alt={it.file.name} />
                )}
                {it.maskDataUrl && it.status !== "done" && (
                  <div className="mask-badge">마킹됨</div>
                )}
              </div>
              <div className="body">
                <div className="name">{it.file.name}</div>
                <div className="row">
                  <span className={`badge ${it.status}`}>{statusLabel[it.status]}</span>
                  {it.status === "pending" && (
                    <button
                      className="btn-ghost btn-small"
                      onClick={() => setMarkingItem(it)}
                      disabled={running}
                    >
                      {it.maskDataUrl ? "마킹 수정" : "마킹"}
                    </button>
                  )}
                  {it.status === "done" && it.resultUrl && (
                    <a className="download" href={it.resultUrl} download={downloadName(it.file)}>
                      <button className="btn-ghost btn-small">다운로드</button>
                    </a>
                  )}
                  {it.status === "error" && (
                    <button className="btn-ghost btn-small" onClick={() => runQueue([it])} disabled={running}>
                      재시도
                    </button>
                  )}
                </div>
                {it.error && <div className="errmsg">{it.error}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {markingItem && (
        <MarkingModal
          item={markingItem}
          onConfirm={(maskDataUrl) => {
            update(markingItem.id, { maskDataUrl });
            setMarkingItem(null);
          }}
          onCancel={() => setMarkingItem(null)}
        />
      )}
    </main>
  );
}
