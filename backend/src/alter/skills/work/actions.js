/**
 * 업무 스킬의 동작 표(2026-12-12 이음오피스 아이디어 2).
 *
 * 할 수 있는 동작을 손으로 다시 적지 않고, 도구 정의(zod의 action 값과 그 설명)에서 만든다. 하지 않는 일은
 * 업무 스킬의 cannot에서 { available: false, reason, where }로 같은 표에 둔다. 도구에 동작을 더하면 표도 따라 바뀐다.
 * 이번 말이 그 업무를 말할 때만 흐름 줄 아래 한 줄로 싣는다(모델이 없는 동작을 지어내거나 큰 동작으로 바꾸지 않게).
 */

const innerOf = (schema) => schema?.def?.innerType || schema?._def?.innerType || null;

/** zod 값에서 enum 값 목록과 설명(default·optional로 감싸도). */
const enumOf = (schema) => {
  let at = schema;
  let description = schema?.description || "";
  for (let i = 0; i < 4 && at; i += 1) {
    if (Array.isArray(at.options) && at.options.every((one) => typeof one === "string")) return { values: at.options, description: description || at.description || "" };
    at = innerOf(at);
    if (!description && at?.description) description = at.description;
  }
  return null;
};

/** 괄호 안 쉼표는 건너뛰고 쉼표로 나눈다. */
const splitTop = (text) => {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of String(text || "")) {
    if (ch === "(" || ch === "（") depth += 1;
    if (ch === ")" || ch === "）") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
};

const shortLabel = (text) => String(text || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();

/**
 * 설명 "rename 이름 바꾸기, copy 양식 하나 복사(…), addMembers/removeMembers 구성원"에서 값마다 짧은 말.
 * 설명에 없는 값은 값 이름 그대로 둔다(계약 테스트가 잡는다).
 */
export const actionLabels = (values, description) => {
  const labels = {};
  for (const part of splitTop(description)) {
    const head = part.match(/^([A-Za-z_]+(?:\/[A-Za-z_]+)*)\s+(.+)$/);
    if (!head) continue;
    const keys = head[1].split("/");
    const label = shortLabel(head[2]);
    keys.forEach((key, index) => {
      if (!values.includes(key) || labels[key]) return;
      // "addMembers/removeMembers 구성원"처럼 둘을 한 말로 묶었으면 더하기·빼기를 붙인다.
      const verb = keys.length > 1 ? (/^(add|set|pin)/.test(key) ? " 더하기" : /^(remove|unset|unpin)/.test(key) ? " 빼기" : "") : "";
      labels[key] = keys.length > 1 && !verb ? `${label}(${index + 1})` : `${label}${verb}`;
    });
  }
  for (const value of values) if (!labels[value]) labels[value] = value;
  return labels;
};

/** 도구 하나의 동작 줄들. action 값이 없는 도구는 도구 하나가 동작 하나. */
export const toolActions = (tool) => {
  const shape = tool?.input?.shape || tool?.input?.def?.shape || null;
  const found = shape?.action ? enumOf(shape.action) : null;
  if (!found) return [{ tool: tool.name, action: null, label: tool.label || tool.name, available: true }];
  const labels = actionLabels(found.values, found.description);
  return found.values.map((action) => ({ tool: tool.name, action, label: labels[action], available: true }));
};

/** 하지 않는 일의 말에서 「화면 위치」를 뽑는다. */
const whereOf = (say) => {
  const spots = String(say || "").match(/「[^」]+」/g);
  return spots ? spots.join(" ") : "";
};

/**
 * 업무 스킬 하나의 동작 표.
 * @param {{ tools: string[], notFor: {say: string, label?: string}[], cannotLabels?: string[] }} skill
 * @param {object[]} tools 이번 턴에 실린 도구(이름으로 찾는다)
 */
export const workActionTable = (skill, tools = []) => {
  const byName = new Map((tools || []).map((tool) => [tool.name, tool]));
  const rows = [];
  for (const name of skill?.tools || []) {
    const tool = byName.get(name);
    if (tool) rows.push(...toolActions(tool));
  }
  (skill?.notFor || []).forEach((row, index) => {
    rows.push({ action: null, label: skill.cannotLabels?.[index] || "", available: false, reason: row.say, where: whereOf(row.say) });
  });
  return rows;
};

/** 흐름 줄 아래 붙일 한 줄. 쓰기 동작이 있는 도구만 동작 이름을 적는다(읽기 도구는 흐름 줄이 말한다). */
export const actionTableLine = (skill, tools = []) => {
  const table = workActionTable(skill, tools);
  const can = [];
  for (const row of table.filter((one) => one.available && one.action)) {
    const last = can[can.length - 1];
    if (last && last.tool === row.tool) last.labels.push(row.label);
    else can.push({ tool: row.tool, labels: [row.label] });
  }
  const cannot = table.filter((one) => !one.available && one.label).map((one) => one.label);
  if (!can.length && !cannot.length) return "";
  const parts = [];
  if (can.length) parts.push(`할 수 있는 동작 ${can.map((one) => `${one.tool}(${one.labels.join(" / ")})`).join(", ")}`);
  if (cannot.length) parts.push(`하지 않는 일 ${cannot.join(", ")}(화면에서)`);
  return `  ${skill.name}: ${parts.join(". ")}. 이 밖의 동작은 지어내거나 다른 동작으로 바꾸지 마세요.`;
};
