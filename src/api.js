const base = (import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000").replace(/\/$/, "");

async function readError(response) {
  const text = await response.text();
  try {
    const data = JSON.parse(text);
    if (typeof data.detail === "string" && data.detail) return data.detail;
  } catch {
    // 响应不是 JSON 时，直接用原文。
  }
  return text || `请求失败 ${response.status}`;
}

export async function fetchHealth() {
  const response = await fetch(`${base}/health`);
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function listAnalysisSessions() {
  const response = await fetch(`${base}/analysis/sessions`);
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function createAnalysisSession(messages = []) {
  const response = await fetch(`${base}/analysis/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function fetchAnalysisSession(sessionId) {
  const response = await fetch(`${base}/analysis/sessions/${encodeURIComponent(sessionId)}`);
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function downloadAnalysisReport(title, content) {
  const response = await fetch(`${base}/analysis/reports/pdf`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, content }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const filename = `${String(title || "分析报告").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 40) || "分析报告"}.pdf`;
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function deleteAnalysisSession(sessionId) {
  const response = await fetch(`${base}/analysis/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function listSessions(userId = "default") {
  const response = await fetch(`${base}/sessions?user_id=${encodeURIComponent(userId)}`);
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function createSession(userId, messages) {
  const response = await fetch(`${base}/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, messages }),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function describeImage(file, text, signal) {
  const body = new FormData();
  body.append("file", file);
  if (text) body.append("text", text);
  const response = await fetch(`${base}/images/describe`, { method: "POST", body, signal });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function saveSessionMessages(sessionId, messages) {
  const response = await fetch(`${base}/sessions/${encodeURIComponent(sessionId)}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: "default", messages }),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function saveRulesDocument(sessionId, content, document, messageIndex) {
  const response = await fetch(`${base}/sessions/${encodeURIComponent(sessionId)}/rules-document`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content,
      title: document?.title || "",
      markdown: document?.markdown || "",
      message_index: messageIndex,
    }),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function fetchSession(sessionId) {
  const response = await fetch(`${base}/sessions/${encodeURIComponent(sessionId)}`);
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function deleteSession(sessionId) {
  const response = await fetch(`${base}/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function streamChat(messages, userId, sessionId, onText, signal) {
  const response = await fetch(`${base}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, session_id: sessionId, messages }),
    signal,
  });
  if (!response.ok) throw new Error(await readError(response));
  if (!response.body) throw new Error("服务没有返回流式内容");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  let sessionFromServer = sessionId ?? null;
  const cancelReader = () => {
    reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancelReader);

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";
      for (const frame of frames) {
        const dataLine = frame.split("\n").find((line) => line.startsWith("data:"));
        if (!dataLine) continue;
        const eventLine = frame.split("\n").find((line) => line.startsWith("event:"));
        const event = eventLine ? eventLine.slice(6).trim() : "";
        let payload;
        try {
          payload = JSON.parse(dataLine.slice(5).trim());
        } catch {
          continue;
        }
        if (signal?.aborted) return { text: full, sessionId: sessionFromServer };
        if (event === "done" && payload.session_id != null) sessionFromServer = payload.session_id;
        if (event === "token" && payload.text) {
          full += payload.text;
          onText(full);
        }
      }
    }
  } finally {
    signal?.removeEventListener("abort", cancelReader);
  }
  return { text: full, sessionId: sessionFromServer };
}

export async function createAfterSalesRulesDocument(question, signal) {
  const response = await fetch(`${base}/documents/after-sales-rules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
    signal,
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function searchKnowledge(query, k) {
  const response = await fetch(`${base}/knowledge/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, k }),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function streamSpeech(text, signal, onChunk) {
  const response = await fetch(`${base}/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });
  if (!response.ok) throw new Error(await readError(response));
  if (!response.body) throw new Error("服务没有返回音频");

  const reader = response.body.getReader();
  const cancelReader = () => {
    reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancelReader);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value?.byteLength) onChunk(value.slice(0));
    }
  } finally {
    signal?.removeEventListener("abort", cancelReader);
  }
}

export async function uploadKnowledge(file) {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch(`${base}/knowledge/files`, { method: "POST", body });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}
