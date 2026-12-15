const FIELD_ROWS = [
  { key: "product_name", label: "商品名称", aliases: ["商品名称", "商品名", "product_name"] },
  { key: "sku", label: "SKU", aliases: ["sku", "SKU"] },
  { key: "arrive_date", label: "到货日期", aliases: ["到货日期", "到货时间", "arrive_date"] },
  { key: "stock", label: "库存", aliases: ["stock", "库存"] },
  { key: "complaint_point", label: "投诉点", aliases: ["投诉点", "客诉", "complaint_point"] },
  { key: "price", label: "价钱", aliases: ["价钱", "售价", "价格", "price"] },
  { key: "competitor_price", label: "竞品价", aliases: ["竞品价", "竞品价格", "competitor_price"] },
  { key: "fabric_note", label: "面料说明", aliases: ["面料说明", "面料", "fabric_note"] },
];

const HEADINGS = [
  ["structured", "结构化信息"],
  ["risks", "风险清单"],
  ["todos", "待办清单"],
];

function textValue(value) {
  if (value == null || typeof value === "boolean") return "";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value.trim();
  return "";
}

function parseJsonObject(text) {
  const raw = text.trim();
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fenced ? fenced[1] : raw;
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const data = JSON.parse(source.slice(start, end + 1).replace(/,\s*([}\]])/g, "$1"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function assignField(found, label, value) {
  const name = String(label || "").trim();
  const text = textValue(value);
  if (!name || !text || /^:?-+:?$/.test(text)) return;
  const field = FIELD_ROWS.find((item) => item.aliases.some((alias) => alias.toLowerCase() === name.toLowerCase()));
  if (field) found[field.key] = text;
}

function parseFields(section) {
  const found = {};
  const data = parseJsonObject(section);
  if (data) {
    for (const field of FIELD_ROWS) {
      for (const alias of field.aliases) {
        if (alias in data) assignField(found, alias, data[alias]);
      }
    }
  }
  for (const line of section.split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim()).filter(Boolean);
    if (cells.length >= 2) assignField(found, cells[0], cells.slice(1).join(" "));
    const pair = line.replace(/^[\s\-*+\d.、]+/, "").match(/^(.{1,20}?)[：:]\s*(.+)$/);
    if (pair) assignField(found, pair[1], pair[2]);
  }
  if (Object.keys(found).length) {
    return FIELD_ROWS.map((field) => ({
      label: field.label,
      value: found[field.key] || "未提供",
    }));
  }
  const text = section.trim();
  return text ? [{ label: "内容", value: text }] : [];
}

function parseItems(section) {
  const lines = section
    .split("\n")
    .map((line) => line.replace(/^[\s\-*+\d.、]+/, "").trim())
    .filter(Boolean);
  if (lines.length === 1 && lines[0] === "无") return [];
  return lines;
}

export function parseAnalysis(content) {
  const text = String(content || "");
  const marks = [];
  for (const [key, name] of HEADINGS) {
    const match = new RegExp(`^#{1,3}\\s*${name}\\s*$`, "m").exec(text);
    if (match) marks.push({ key, index: match.index, end: match.index + match[0].length });
  }
  marks.sort((a, b) => a.index - b.index);
  const bodies = { structured: "", risks: "", todos: "" };
  const seen = { structured: false, risks: false, todos: false };
  marks.forEach((mark, index) => {
    const next = marks[index + 1]?.index ?? text.length;
    bodies[mark.key] = text.slice(mark.end, next).trim();
    seen[mark.key] = true;
  });
  const preface = marks.length ? text.slice(0, marks[0].index).trim() : "";
  const confirm = preface.startsWith("需要确认")
    ? preface.split("：").slice(1).join("：").trim()
    : "";
  return {
    hasCards: marks.length > 0,
    seen,
    confirm,
    fields: seen.structured ? parseFields(bodies.structured) : [],
    risks: seen.risks ? parseItems(bodies.risks) : [],
    todos: seen.todos ? parseItems(bodies.todos) : [],
  };
}
