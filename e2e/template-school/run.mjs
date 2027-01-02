/**
 * 가상 학교에서 기본 보드 활동 템플릿을 하나씩 운영해 본다. 화면이 아니라 서버의 API를 역할별 로그인으로 부른다.
 *   소유자가 기본 템플릿을 넣는다 → 교사가 보드에 적용해 공개한다 → 학생·학부모·교사가 낸다 → 결재한다 → 답을 적는다 → 다시 읽는다
 * 한 가지라도 어긋난 템플릿은 「탈락」이다. 결과는 out 파일(JSON)에 쓴다.
 */
import fs from "node:fs";
import { PASSWORDS, castOf } from "./cast.mjs";

const [, , boardId, out = "result.json"] = process.argv;
const API = "http://localhost:8080/api";
const DAY = 86400000;

const login = async (academyId, userId, password) => {
  const res = await fetch(`${API}/users/login/local`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ academyId, userId, password }) });
  if (!res.ok) throw new Error(`${userId} 로그인 ${res.status}`);
  const cookie = res.headers.getSetCookie().map((one) => one.split(";")[0]).join("; ");
  return async (method, path, body) => {
    const answer = await fetch(API + path, { method, headers: { "content-type": "application/json", cookie }, body: body && JSON.stringify(body) });
    const text = await answer.text();
    let value = text;
    try { value = JSON.parse(text); } catch { /* 빈 응답 */ }
    return { status: answer.status, body: value };
  };
};

const people = Object.fromEntries(await Promise.all(Object.entries(PASSWORDS).map(async ([id, password]) => [id, await login("demo", id, password)])));
const profile = {};
for (const id of Object.keys(PASSWORDS)) {
  const { user } = (await people[id]("GET", "/users/current")).body;
  profile[id] = { user: user._id, userId: user.userId, userName: user.userName };
}
const owner = await login("root", "owner1", "Owner123!");
await owner("POST", "/templates/defaults", {});

/** 평일 날짜. n번째 응답마다 다른 날을 써 자리 제한에 걸리지 않게 한다 */
let dayAt = 3;
const nextWeekday = () => {
  let day;
  do { day = new Date(Date.now() + dayAt * DAY); dayAt += 1; } while ([0, 6].includes(day.getUTCDay()));
  return day.toISOString().slice(0, 10);
};
const picture = { originalName: "a.png", key: "demo/forms/a.png", mimeType: "image/png", size: 10 };
const APPROVERS = ["teacher1", "admin1", "teacher1"];

/** 표에 두 줄을 쓴다. 셈하는 금액 칸은 비워 서버가 채우는지 본다: 2 × 1,500 + 3 × 1,000 = 6,000 */
const PRICED = { 수량: ["2", "3"], 단가: ["1,500", "1,000"], "수업 시간": ["2", "3"], "시간당 수당": ["1,500", "1,000"], 금액: ["", ""] };
const tableAnswer = (content) => {
  const [head, rule] = content.split("\n");
  const names = head.split("|").slice(1, -1).map((name) => name.trim());
  return [head, rule, ...[0, 1].map((at) => `| ${names.map((name) => PRICED[name]?.[at] ?? `시험 ${at + 1}`).join(" | ")} |`)].join("\n");
};
/** 「학생」 질문에서 고를 사람. 사람마다 자기에게 보이는 학생 가운데 첫 학생이다(trial이 채운다) */
let pupil;

const answerOf = (field, choices) => {
  if (field.validation?.calc) return undefined; // 서버가 셈한다
  if (field.validation?.table) return tableAnswer(field.content);
  switch (field.type) {
    case "userSelect": return pupil;
    case "text": return "시험 답";
    case "textarea": return "시험으로 적은 자세한 글입니다.";
    case "docResponse": return `${field.content || ""}\n\n시험으로 채운 글`;
    case "number": return 3;
    case "scale": case "rating": return 4;
    case "date": return nextWeekday();
    case "multiDate": return [nextWeekday()];
    case "time": return "10:00";
    case "checkbox": return true;
    case "link": return "https://example.com";
    case "radio": case "select": return choices[field._id] ?? field.options[0];
    case "multiSelect": return [choices[field._id] ?? field.options[0]];
    case "file": return [picture];
    case "signature": return { ...picture, signedAt: new Date().toISOString() };
    case "approval": return { steps: field.approvalLine.steps.map((step, i) => ({ order: step.order, label: step.label, mode: "pick", approver: profile[APPROVERS[i]] })) };
    case "circulation": return { users: [profile.admin1] };
    default: return undefined;
  }
};
const shows = (field, data) => {
  const rule = field.displayCondition;
  if (!rule?.enabled) return true;
  const answered = (one) => data[one.fieldId] !== undefined && data[one.fieldId] !== "";
  const TESTS = { isNotEmpty: answered, notEquals: (one) => String(data[one.fieldId]) !== one.value };
  const hits = rule.conditions.map((one) => TESTS[one.operator]?.(one) ?? [data[one.fieldId]].flat().includes(one.value));
  return rule.logic === "or" ? hits.some(Boolean) : hits.every(Boolean);
};
const respondentFields = (form) => form.fields.filter((field) => field.permission !== "owner" && field.type !== "content");
const filled = (form, choices = {}) => {
  const data = {};
  for (const field of respondentFields(form)) {
    if (!shows(field, data)) continue;
    const value = answerOf(field, choices);
    if (value !== undefined) data[field._id] = value;
  }
  // 남은 금액은 서버가 셈하므로, 그 값을 보고 나타나는 칸도 함께 적는다
  for (const field of respondentFields(form)) if (field.displayCondition?.conditions?.some((one) => one.operator === "notEquals")) data[field._id] = answerOf(field, choices);
  return data;
};

const trial = async (template) => {
  const fails = [];
  const passed = [];
  const must = (name, ok, detail = "") => (ok ? passed.push(name) : fails.push(`${name}${detail ? `: ${detail}` : ""}`));
  const { by, other, role } = castOf(template.title);
  const english = template.locale === "en";

  const applied = await people.teacher1("POST", `/templates/${template._id}/apply`, { board: boardId });
  must("적용", applied.status === 200, JSON.stringify(applied.body).slice(0, 120));
  if (applied.status !== 200) return { title: template.title, role, fails, passed };
  const id = applied.body.form._id;
  const hidden = await people[by]("GET", `/alt-forms/${id}`);
  must("공개 전에는 보이지 않음", hidden.status !== 200);
  const opened = await people.teacher1("PUT", `/alt-forms/${id}`, { isDraft: false });
  must("공개", opened.status === 200);
  const form = (await people.teacher1("GET", `/alt-forms/${id}`)).body.form ?? opened.body.form;
  const fields = form.fields;
  const owned = fields.filter((field) => field.permission === "owner");
  const asked = respondentFields(form);
  const picker = asked.find((field) => field.validation?.people === "student");
  if (picker) {
    const search = async (who, q = "") => (await people[who]("GET", `/alt-sheet-rows/students?form=${id}${q && `&q=${encodeURIComponent(q)}`}`)).body;
    const found = await search(by, by.startsWith("parent") ? "" : profile.student2.userName);
    pupil = by.startsWith("parent") ? found.mine?.[0] : found.students?.[0];
    must("학생을 찾아 고름", !!pupil?.userName && !!pupil?.grade, JSON.stringify(found).slice(0, 120));
    if (by.startsWith("parent")) {
      const names = (await search(by, profile.student2.userName)).students?.map((one) => one.userName) ?? [];
      must("학부모는 남의 자녀를 못 찾음", !names.includes(profile.student2.userName), names.join(", "));
    }
  }
  const sums = asked.filter((field) => field.validation?.calc?.op === "sum");
  const direct = !!form.settings?.directInputMode;
  const effort = { required: asked.filter((f) => f.required && !f.displayCondition?.enabled).length, all: asked.length, writing: asked.filter((f) => f.required && !f.displayCondition?.enabled && ["textarea", "docResponse"].includes(f.type)).length };

  if (direct) {
    const data = Object.fromEntries(fields.map((field) => [field._id, answerOf(field, {})]));
    const made = await people.teacher1("POST", "/alt-sheet-rows/bulk", { form: id, rows: [{ data }] });
    must("교사가 바로 적음", made.status === 200, `${made.status}`);
    const mine = await people.teacher1("GET", `/alt-sheet-rows?form=${id}`);
    must("다시 읽음", mine.body.rows?.length === 1);
    for (const who of ["student1", "parent1"]) {
      const seen = await people[who]("GET", `/alt-sheet-rows?form=${id}`);
      const leaked = JSON.stringify(seen.body).includes("시험 답");
      must(`${who === "student1" ? "학생" : "학부모"}에게 안 보임`, !leaked);
    }
    return { title: template.title, category: template.category, role: "교사", english, id, effort, fails, passed };
  }

  // 빈 응답과, 필수 칸을 하나씩 비운 응답은 막혀야 한다.
  const empty = await people[by]("POST", "/alt-sheet-rows", { form: id, data: {} });
  must("빈 응답 막음", empty.status === 400, `${empty.status}`);
  const whole = filled(form);
  const loose = [];
  for (const field of asked.filter((one) => one.required && one._id in whole)) {
    if (field.type === "aiChat") continue;
    const { [field._id]: _gone, ...rest } = whole;
    // 이 답에 기대는 조건부 칸도 함께 빼야 까닭이 이 칸 하나다.
    const res = await people[by]("POST", "/alt-sheet-rows", { form: id, data: rest });
    if (res.status !== 400) loose.push(`${field.label}(${res.status})`);
  }

  // 갈래마다 한 번씩 낸다: 조건을 여는 답을 모두 밟는다.
  const branches = [{}];
  for (const field of asked.filter((one) => ["radio", "select"].includes(one.type)))
    if (fields.some((one) => one.displayCondition?.conditions?.some((c) => c.fieldId === field._id))) for (const option of field.options) branches.push({ [field._id]: option });
  // 조건을 열어야 보이는 필수 칸도, 그 갈래에서 비우면 막혀야 한다. 막지 못한 응답은 저장되므로 자리 제한이 없는 활동만 본다.
  for (const choices of branches.slice(1)) {
    const sent = filled(form, choices);
    for (const field of asked.filter((one) => one.required && one.displayCondition?.enabled && one._id in sent)) {
      const { [field._id]: _gone, ...rest } = sent;
      const res = await people[by]("POST", "/alt-sheet-rows", { form: id, data: rest });
      if (res.status !== 400) loose.push(`${Object.values(choices)[0]} → ${field.label}(${res.status})`);
    }
  }
  must("필수 칸마다 막음", loose.length === 0, loose.join(", "));
  const rows = [];
  let chosen;
  const ai = asked.some((one) => one.type === "aiChat" && one.required);
  for (const choices of branches) {
    const sent = filled(form, choices);
    const res = await people[by]("POST", "/alt-sheet-rows", { form: id, data: sent, ...(rows.length && !form.settings.allowMultipleResponses ? { row: rows[0]._id } : {}) });
    if (ai) { must("AI 대화 없이는 못 냄", res.status === 400); break; }
    must(`제출 ${Object.values(choices)[0] ?? "기본"}`, res.status === 200, JSON.stringify(res.body).slice(0, 160));
    if (res.status === 200) {
      rows.push(res.body.row);
      must("합계를 서버가 셈함", sums.every((field) => res.body.row.data[field._id] === "6000"), JSON.stringify(sums.map((field) => res.body.row.data[field._id])));
    }
  }
  if (rows.length) {
    // 한 번만 내는 활동은 갈래마다 같은 응답을 고쳐 냈으므로 마지막 것이 지금 응답이다.
    // 이어 쓰는 활동은 맨 먼저 옮기는 답이 있는 응답으로 본다(출장인 근무 신청, 고칠 곳이 있는 점검).
    const about = form.settings.next?.map?.[0]?.from;
    const row = form.settings.allowMultipleResponses ? rows.find((one) => !about || one.data[about]) ?? rows[0] : rows.at(-1);
    chosen = row._id;
    const all = await people.teacher1("GET", `/alt-sheet-rows?form=${id}`);
    must("교사가 모두 읽음", all.body.rows?.length >= (form.settings.allowMultipleResponses ? rows.length : 1), `${all.body.rows?.length}`);
    // 결재를 끝까지
    for (const field of asked.filter((one) => one.type === "approval")) {
      const early = await people[by]("PUT", `/alt-sheet-rows/${row._id}`, { data: { [field._id]: { status: "approved" } } });
      must("차례가 아닌 사람은 결재 못 함", early.status === 403, `${early.status}`);
      for (const [index, step] of field.approvalLine.steps.entries()) {
        const res = await people[APPROVERS[index]]("PUT", `/alt-sheet-rows/${row._id}`, { data: { [field._id]: { status: "approved" } } });
        must(`결재 ${step.label}`, res.status === 200, JSON.stringify(res.body).slice(0, 120));
      }
      const done = (await people.teacher1("GET", `/alt-sheet-rows?form=${id}`)).body.rows.find((one) => one._id === row._id);
      must("결재 완료", done?.data?.[field._id]?.steps?.every((one) => one.status === "approved"));
    }
    // 답 적기
    if (owned.length) {
      const data = Object.fromEntries(owned.map((field) => [field._id, field.type === "text" || field.type === "textarea" ? `받는 사람의 글 ${field.visibleToRespondent ? "공개" : "비공개"}` : answerOf(field, {})]));
      const res = await people.teacher1("PUT", `/alt-sheet-rows/${row._id}`, { data });
      must("답 적기", res.status === 200, JSON.stringify(res.body).slice(0, 120));
      const mine = JSON.stringify((await people[by]("GET", `/alt-sheet-rows/my?form=${id}`)).body);
      const seen = JSON.parse(mine).rows?.find((one) => one._id === row._id)?.data ?? {};
      must("낸 사람이 답을 봄", owned.filter((one) => one.visibleToRespondent).every((one) => seen[one._id] !== undefined));
      must("내부 메모는 숨김", owned.filter((one) => !one.visibleToRespondent).every((one) => seen[one._id] === undefined));
    }
    // 남의 응답
    if (!form.settings.shareResponses) {
      const peek = await people[other]("GET", `/alt-sheet-rows?form=${id}`);
      must("남의 응답은 안 보임", !(peek.body.rows ?? []).some((one) => one._respondent === profile[by].user), `${peek.status}`);
      const direct = await people[other]("GET", `/alt-sheet-rows/${row._id}`);
      must("주소로도 못 봄", direct.status >= 400, `${direct.status}`);
    }
    // 자리 제한: 다른 사람이 같은 자리를 잡으면 막힌다.
    const seats = fields.filter((one) => one.duplicateCheck?.enabled);
    if (seats.length && seats[0].duplicateCheck.allowedCount === 1) {
      const data = filled(form);
      for (const seat of seats) data[seat._id] = row.data[seat._id];
      const res = await people[by === "parent1" ? "parent2" : "teacher1"]("POST", "/alt-sheet-rows", { form: id, data });
      must("같은 자리는 한 번만", res.status >= 400, `${res.status}`);
    }
  }
  return { title: template.title, category: template.category, role, by, english, id, effort, fails, passed, row: chosen, next: form.settings.next };
};

const { templates } = (await people.admin1("GET", "/templates")).body;
const results = [];
for (const template of templates.filter((one) => one.kind === "boardActivity")) results.push(await trial(template));

/** 결재가 끝난 응답에서 다음 활동을 이어 쓴다(지출 품의 → 지출 정산) */
const carryOn = async (result) => {
  const target = results.find((one) => one.title === result.next.title);
  const must = (name, ok, detail = "") => (ok ? result.passed.push(name) : result.fails.push(`${name}: ${detail}`));
  const me = people[result.by];
  const read = async (who) => (await who("GET", `/alt-sheet-rows/next?row=${result.row}`)).body.next;
  const ready = await read(me);
  must("이어 쓸 활동이 나옴", ready?.ready && ready.form === target.id, JSON.stringify(ready));
  must("남에게는 안 나옴", (await read(people.teacher1)) === null);
  const { items } = (await me("GET", `/alt-sheet-rows/carry?form=${target.id}`)).body;
  const item = items.find((one) => one.row === result.row);
  must("답이 이어짐", Object.keys(item?.data ?? {}).length === result.next.map.length, JSON.stringify(item?.data));
  const form = (await me("GET", `/alt-forms/${target.id}`)).body.form;
  const made = await me("POST", "/alt-sheet-rows", { form: target.id, data: { ...filled(form), ...item?.data }, from: result.row });
  must("이어 쓴 응답을 냄", made.status === 200 && made.body.row._from?.row === result.row, JSON.stringify(made.body).slice(0, 160));
  must("이미 쓴 것을 앎", (await read(me))?.made === made.body.row?._id);
};
for (const result of results.filter((one) => one.next && one.row)) await carryOn(result);

fs.writeFileSync(out, JSON.stringify(results, null, 2));
for (const one of results) console.log(`${one.fails.length ? "탈락" : "통과"}  ${one.title}  확인 ${one.passed.length}  필수 ${one.effort?.required}/${one.effort?.all} 글 ${one.effort?.writing}${one.fails.map((f) => `\n      - ${f}`).join("")}`);
console.log(`\n통과 ${results.filter((one) => !one.fails.length).length} / ${results.length}`);
