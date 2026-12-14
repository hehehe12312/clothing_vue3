import assert from "node:assert/strict";
import test from "node:test";
import { GREETING, isBlankSession, titleFrom, withGreeting } from "./sessions.js";

test("空会话补上开场白", () => {
  const greeting = [{ role: "assistant", content: GREETING }];

  assert.equal(GREETING, "有什么我可以帮你的吗？");
  assert.deepEqual(withGreeting([]), greeting);
  assert.deepEqual(withGreeting(), greeting);
  assert.deepEqual(withGreeting(null), greeting);
});

test("已有消息时不重复插入开场白", () => {
  const messages = [{ role: "user", content: "库存 12" }];

  assert.equal(withGreeting(messages), messages);
});

test("只有开场白时会话算空白", () => {
  assert.equal(isBlankSession([{ role: "assistant", content: GREETING }]), true);
});

test("没有消息时会话算空白", () => {
  assert.equal(isBlankSession([]), true);
  assert.equal(isBlankSession(), true);
});

test("有用户消息时可以新建会话", () => {
  assert.equal(isBlankSession([{ role: "user", content: "库存 12" }]), false);
});

test("会话标题最多 20 个字符，空白文本用新会话", () => {
  const long = "一二三四五六七八九十一二三四五六七八九十多余";

  assert.equal(titleFrom(long), long.slice(0, 20));
  assert.equal(titleFrom(long).length, 20);
  assert.equal(titleFrom("山脊  冲锋衣"), "山脊 冲锋衣");
  assert.equal(titleFrom("  \n  "), "新会话");
});
