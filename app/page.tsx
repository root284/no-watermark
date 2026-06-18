"use client";

import { useCallback, useRef, useState } from "react";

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
}

let counter = 0;
const newId = () => `${Date.now()}-${counter++}`;

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [memo, setMemo] = useState("");
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((files: FileList | File[]) => {
    const accepted = Array.from(files).filter((f) => ACCEPTED.includes(f.type));
    if (accepted.length === 0) return;
    setItems((prev) => {
      const room = Math.max(0, MAX_BATCH - prev.length);
      const next = accepted.slice(0, room).map((file) => ({
        id: newId(),
        file,
        originalUrl: URL.createObjectURL(file),
        status: "pending" as Status,
      }));
      return [...prev, ...next];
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

      const headers: Record<string, string> = {};
      const pw = localStorage.getItem("app_password");
      if (pw) headers["x-app-password"] = pw;

      let res = await fetch("/api/remove", { method: "POST", body: form, headers });

      if (res.status === 401) {
        const entered = window.prompt("접근 비밀번호를 입력하세요");
        if (entered) {
          localStorage.setItem("app_password", entered);
          res = await fetch("/api/remove", {
            method: "POST",
            body: form,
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
      while (queue.length) {
        const item = queue.shift()!;
        await processOne(item, memo);
      }
    });
    await Promise.all(workers);
    setRunning(false);
  }

  const removeWatermarks = () => {
    const targets = items.filter((it) => it.status === "pending" || it.status === "error");
    if (targets.length) runQueue(targets);
  };

  const retry = (item: Item) => runQueue([item]);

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
    const base = dot > 0 ? file.name.slice(0, dot) : file.name;
    return `${base}-nowatermark.png`;
  };

  const doneItems = items.filter((it) => it.status === "done");
  const hasWork = items.some((it) => it.status === "pending" || it.status === "error");
  const statusLabel: Record<Status, string> = {
    pending: "대기",
    processing: "처리중",
    done: "완료",
    error: "실패",
  };

  return (
    <main className="wrap">
      <h1>워터마크 제거</h1>
      <p className="subtitle">
        본인 소유 이미지의 워터마크 제거용입니다. 권리 없는 타인의 워터마크 제거에는
        사용하지 마세요.
      </p>

      <div
        className={`dropzone${dragging ? " dragging" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <div className="big">이미지를 여기로 드래그하거나 클릭해서 선택</div>
        <div className="small">
          PNG · JPG · WEBP · 한 번에 최대 {MAX_BATCH}장
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(",")}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <textarea
        className="memo"
        placeholder="메모 (선택): 특이사항이나 요청을 적으면 참고합니다. 예) 오른쪽 아래 로고만 지워줘"
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
      />

      <div className="actions">
        <button className="btn-primary" onClick={removeWatermarks} disabled={running || !hasWork}>
          {running ? "처리 중…" : "워터마크 제거"}
        </button>
        {items.length > 0 && (
          <button className="btn-ghost" onClick={reset} disabled={running}>
            초기화
          </button>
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
              </div>
              <div className="body">
                <div className="name">{it.file.name}</div>
                <div className="row">
                  <span className={`badge ${it.status}`}>{statusLabel[it.status]}</span>
                  {it.status === "done" && it.resultUrl && (
                    <a className="download" href={it.resultUrl} download={downloadName(it.file)}>
                      <button className="btn-ghost btn-small">다운로드</button>
                    </a>
                  )}
                  {it.status === "error" && (
                    <button className="btn-ghost btn-small" onClick={() => retry(it)} disabled={running}>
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

      {doneItems.length > 1 && (
        <div className="toolbar">
          <span className="notice">완료 {doneItems.length}장 — 각 카드에서 개별 다운로드하세요.</span>
        </div>
      )}
    </main>
  );
}
