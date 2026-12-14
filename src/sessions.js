export const GREETING = "有什么我可以帮你的吗？";

export function withGreeting(messages) {
  if (Array.isArray(messages) && messages.length) return messages;
  return [{ role: "assistant", content: GREETING }];
}

export function isBlankSession(messages) {
  if (!Array.isArray(messages)) return true;
  return !messages.some((message) => message?.role === "user" && String(message.content || "").trim());
}

export function titleFrom(text) {
  const compact = text.trim().replace(/\s+/g, " ");
  return compact.slice(0, 20) || "新会话";
}
