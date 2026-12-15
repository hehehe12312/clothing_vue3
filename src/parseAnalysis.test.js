import assert from "node:assert/strict";
import test from "node:test";
import { parseAnalysis } from "./parseAnalysis.js";

const LABELS = ["商品名称", "SKU", "到货日期", "库存", "投诉点", "价钱", "竞品价", "面料说明"];

test("带字段名的三段回复补齐八行，无风险时清单为空", () => {
  const parsed = parseAnalysis(`## 结构化信息
- 商品名称：山脊冲锋衣
- SKU：SS-100
- 库存：12
## 风险清单
无
## 待办清单
- 安排补货`);

  assert.equal(parsed.hasCards, true);
  assert.deepEqual(parsed.fields.map((row) => row.label), LABELS);
  assert.equal(parsed.fields.find((row) => row.label === "商品名称").value, "山脊冲锋衣");
  assert.equal(parsed.fields.find((row) => row.label === "SKU").value, "SS-100");
  assert.equal(parsed.fields.find((row) => row.label === "库存").value, "12");
  for (const label of ["到货日期", "投诉点", "价钱", "竞品价", "面料说明"]) {
    assert.equal(parsed.fields.find((row) => row.label === label).value, "未提供");
  }
  assert.deepEqual(parsed.risks, []);
  assert.deepEqual(parsed.todos, ["安排补货"]);
});

test("没有字段名时结构化信息用一行内容", () => {
  const parsed = parseAnalysis(`## 结构化信息
山脊冲锋衣
## 风险清单
库存偏低
## 待办清单
安排补货`);

  assert.deepEqual(parsed.fields, [{ label: "内容", value: "山脊冲锋衣" }]);
  assert.deepEqual(parsed.risks, ["库存偏低"]);
  assert.deepEqual(parsed.todos, ["安排补货"]);
});

test("需要确认显示在表格前面", () => {
  const parsed = parseAnalysis(`需要确认：这条竞品价对应哪一款？东面冲锋衣、西面冲锋衣，还是南面冲锋衣？确认前不写入竞品价。

## 结构化信息
- 商品名称：东面冲锋衣、西面冲锋衣、南面冲锋衣
- 竞品价：未提供
## 风险清单
无
## 待办清单
无`);

  assert.equal(parsed.confirm, "这条竞品价对应哪一款？东面冲锋衣、西面冲锋衣，还是南面冲锋衣？确认前不写入竞品价。");
  assert.equal(parsed.fields.find((row) => row.label === "竞品价").value, "未提供");
});

test("资料不足时不拆成三块卡片", () => {
  const parsed = parseAnalysis("资料不足");

  assert.equal(parsed.hasCards, false);
  assert.deepEqual(parsed.fields, []);
  assert.deepEqual(parsed.risks, []);
  assert.deepEqual(parsed.todos, []);
});

test("JSON 里的 null 保持为未提供", () => {
  const parsed = parseAnalysis(`## 结构化信息
{"ok":true,"product_name":"山脊冲锋衣","sku":"SS-100","arrive_date":null,"stock":12,"complaint_point":null,"competitor_price":"399","fabric_note":null}
## 风险清单
库存偏低
## 待办清单
安排补货`);

  assert.equal(parsed.fields.find((row) => row.label === "商品名称").value, "山脊冲锋衣");
  assert.equal(parsed.fields.find((row) => row.label === "SKU").value, "SS-100");
  assert.equal(parsed.fields.find((row) => row.label === "库存").value, "12");
  assert.equal(parsed.fields.find((row) => row.label === "竞品价").value, "399");
  for (const label of ["到货日期", "投诉点", "价钱", "面料说明"]) {
    assert.equal(parsed.fields.find((row) => row.label === label).value, "未提供");
  }
});
