/** 견본은 Alter가 본받는 글이라 수와 날짜가 틀리면 안 된다. 적힌 값을 여기서 다시 셈한다. */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { exemplarKind } from "../../src/alter/core/exemplars.js";
import { hangulAmount } from "../../src/utils/hangulAmount.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "../../src/data/exemplars");
const ALL = fs
  .readdirSync(DIR)
  .filter((name) => name.endsWith(".json"))
  .map((name) => [name.replace(".json", ""), JSON.parse(fs.readFileSync(path.join(DIR, name), "utf8"))]);
const byId = Object.fromEntries(ALL);
const tableWith = (id, head) => byId[id].content.blocks.find((block) => block.kind === "table" && block.head.includes(head)).rows;
const num = (text) => Number(text.replace(/\D/g, ""));
const sum = (values) => values.reduce((all, one) => all + one, 0);

test.each(ALL)("%s: 이름, 좋은 까닭, 지어낸 이름이 있고 표의 칸 수가 맞다", (id, one) => {
  expect(one.id).toBe(id);
  expect(one.why.length).toBeGreaterThan(2);
  const text = JSON.stringify(one.content);
  one.madeUp.forEach((name) => expect(text).toContain(name));
  one.content.blocks
    .filter(({ kind }) => kind === "table")
    .forEach(({ head, rows, widths }) => {
      expect(widths).toHaveLength(head.length);
      rows.forEach((row) => expect(row).toHaveLength(head.length));
    });
});

test.each(ALL)("%s: 날짜와 요일이 맞다", (id, one) => {
  const found = [...JSON.stringify(one.content).matchAll(/(\d{1,2})(?:\. |월 )(\d{1,2})(?:\.|일)\((.)\)/g)];
  if (!["worksheet", "exam", "reading", "rubric"].includes(id)) expect(found.length).toBeGreaterThan(0);
  found.forEach(([text, month, day, weekday]) => {
    expect([text, "일월화수목금토"[new Date(Date.UTC(2026, month - 1, day)).getUTCDay()]]).toEqual([text, weekday]);
  });
});

test("보고서의 예산은 항목을 더하면 합계이고, 예산에서 집행을 빼면 잔액이다", () => {
  const rows = tableWith("report", "잔액(원)").map((row) => row.slice(2).map(num));
  const total = rows.pop();
  expect([0, 1, 2].map((col) => sum(rows.map((row) => row[col])))).toEqual(total);
  [...rows, total].forEach(([plan, spent, left]) => expect(plan - spent).toBe(left));
});

test("설문의 응답 수는 모두 44명이고 긍정 응답의 비율이 맞다", () => {
  tableWith("report", "긍정 응답").forEach((row) => {
    const counts = row.slice(1, 5).map(num);
    const good = counts[0] + counts[1];
    expect(sum(counts)).toBe(44);
    expect(row[5]).toContain(`${good}명 (${((good / 44) * 100).toFixed(1)}%)`);
  });
});

test("채점 기준표는 배점의 합이 만점이고, 칸마다 점수가 있으며, 채점한 예와 가장 낮은 점수의 셈이 맞다", () => {
  const { blocks, meta } = byId.rubric.content;
  const rows = tableWith("rubric", "잘함");
  const cells = rows.map((row) => row.slice(1).map((cell) => num(cell.match(/^\*\*(\d+)점\*\*/)[1])));
  expect(cells.map((row) => row[0])).toEqual(rows.map((row) => num(row[0].split("\n")[1])));
  expect(sum(cells.map((row) => row[0]))).toBe(num(meta[1]));
  const text = JSON.stringify(blocks);
  expect(text).toContain(`가장 낮은 점수는 ${sum(cells.map((row) => row.at(-1)))}점`);
  const [how, total] = blocks.find((block) => block.kind === "note").lines[1].split("=");
  const marks = how.split("+").map(num);
  expect(marks.every((mark, i) => cells[i].includes(mark))).toBe(true);
  expect(sum(marks)).toBe(num(total));
});

test("인수인계서는 하고 있는 일의 기한이 이른 차례이고, 앞머리의 기한과 수가 표와 같다", () => {
  const { blocks } = byId.handover.content;
  const rows = tableWith("handover", "기한");
  const days = rows.map((row) => row[3].match(/\d+/g).map(Number)).map(([month, day]) => month * 100 + day);
  expect([...days].sort((a, b) => a - b)).toEqual(days);
  const lead = [...blocks[0].text.matchAll(/(\d+)월 (\d+)일/g)].map(([, month, day]) => Number(month) * 100 + Number(day));
  expect(lead).toEqual([days[0], days.at(-1)]);
  expect(rows[2][1]).toContain("7명 가운데 5명");
  expect(JSON.stringify(blocks)).toContain("계약서 5장");
});

test.each([
  ["동아리 담당자 인수인계서 초안 써 줘", "handover"],
  ["방송 장비 매뉴얼 만들어 줘", "manual"],
  ["과학 탐구 보고서 채점 기준표 만들어 줘", "rubric"],
  ["토론 수업에 쓸 루브릭 짜 줘", "rubric"],
  ["수행평가 채점 기준표 만들어 줘. 10점 만점", "rubric"],
  ["수행평가 안내문 써 줘. 채점 기준표도 넣어서", "task"],
  ["수행평가 계획 세워 줘. 채점 기준표까지", "assessment-plan"],
  ["시험지 다섯 문항이랑 채점 기준표", "exam"],
])("채점 기준표를 가른다: %s", (said, kind) => {
  expect(exemplarKind(said)).toBe(kind);
});

test("평가 계획은 비율이 100, 요소 배점의 합이 그 평가의 점수, 점수 예의 합이 맞다", () => {
  const { blocks } = byId["assessment-plan"].content;
  const shares = tableWith("assessment-plan", "비율").map((row) => num(row[1]));
  expect(sum(shares.slice(0, 4))).toBe(shares[4]);
  blocks.forEach((block, i) => {
    if (block.kind !== "table" || !block.head.includes("잘함")) return;
    const full = num(blocks.slice(0, i).reverse().find((one) => one.kind === "heading").text);
    const points = block.rows.map((row) => num(row[0].split("\n")[1]));
    expect(sum(points)).toBe(full);
    block.rows.forEach((row, at) => expect(parseInt(row[1].slice(2), 10)).toBe(points[at]));
  });
  const [record, essay, circuit, exam, , part, total] = blocks.find(({ title }) => title === "점수를 더하는 예").lines[0].match(/\d+/g).map(Number);
  expect([exam * 0.3, record + essay + circuit + part]).toEqual([part, total]);
});

test("여러 번 모이는 계획은 회차마다 90분이고, 두 주 간격이며, 예산의 곱과 합이 총액과 맞다", () => {
  const steps = tableWith("series-plan", "회차");
  steps.forEach((row) => expect(sum([...row[1].matchAll(/(\d+)분(?= →|$)/g)].map((hit) => Number(hit[1])))).toBe(90));
  const days = steps.map((row) => row[0].match(/(\d+)\. (\d+)\./).slice(1).map(Number)).map(([month, day]) => Date.UTC(2026, month - 1, day) / 86400000);
  days.slice(1).forEach((day, i) => expect(day - days[i]).toBe(14));
  const rows = tableWith("series-plan", "셈");
  const total = num(rows.at(-1)[2]);
  rows.slice(0, -1).forEach((row) => expect(row[1].split("×").map(num).reduce((all, one) => all * one, 1)).toBe(num(row[2])));
  expect(sum(rows.slice(0, -1).map((row) => num(row[2])))).toBe(total);
  expect((num(rows[4][2]) / total) * 100).toBe(16);
});

test.each([
  ["텃밭 동아리 운영 계획서 써 줘", "series-plan"],
  ["방과후학교 운영 계획서 써 줘", "series-plan"],
  ["동아리 발표회 행사 계획서 써 줘", "event-plan"],
])("여러 번 모이는 계획을 하루 행사와 가른다: %s", (said, kind) => {
  expect(exemplarKind(said)).toBe(kind);
});

test("이용 규칙은 규칙의 수, 태블릿과 학생의 수가 글과 표에서 같다", () => {
  const text = JSON.stringify(byId.rules.content);
  expect(tableWith("rules", "까닭")).toHaveLength(5);
  expect(text).toContain("다섯 가지");
  expect(num(text.match(/학생 (\d+)명/)[1])).toBe(num(text.match(/태블릿은 (\d+)대/)[1]) * 2);
  expect(text).toContain("24대가 모두 꽂혔는지");
  expect(byId.rules.content.blocks.find(({ kind }) => kind === "list").items).toHaveLength(3);
});

test.each([
  ["학급 규칙 써 줘", "rules"],
  ["도서관 운영 규정 써 줘", "rules"],
  ["과학실 안전 수칙 만들어 줘", "rules"],
  ["운영 규정 개정 안건 설명 자료 만들어 줘", "agenda"],
  ["학급 규칙 정하는 수업 지도안 짜 줘", "lesson-plan"],
])("규칙을 가른다: %s", (said, kind) => {
  expect(exemplarKind(said)).toBe(kind);
});

test("품의서는 수량과 단가를 곱한 값, 합계와 한글 금액, 수량의 근거가 맞다", () => {
  const text = byId.proposal.content.blocks[0].markdown;
  const rows = [...text.matchAll(/\| (\d+)[개포기]+ \| ([\d,]+) \| ([\d,]+) \|/g)].map((hit) => hit.slice(1).map(num));
  expect(rows).toHaveLength(4);
  rows.forEach(([count, price, total]) => expect(count * price).toBe(total));
  const total = sum(rows.map((row) => row[2]));
  expect(text).toContain(`금${total.toLocaleString("en-US")}원(금${hangulAmount(total)}원)`);
  expect([72 / 4, 2 * 2, 12, 12 * 20]).toEqual(rows.map(([count]) => count));
});

test("기안문은 인원의 합, 산출 근거, 합계와 한글 금액이 맞고 하루의 차례에 빈 때가 없다", () => {
  const text = byId.approval.content.blocks[0].markdown;
  const [students, boys, girls, teachers, all] = /학생 (\d+)명\(남 (\d+)명, 여 (\d+)명\), 인솔 교사 (\d+)명, 모두 (\d+)명/.exec(text).slice(1).map(Number);
  expect([boys + girls, students + teachers]).toEqual([students, all]);
  const rows = [...text.matchAll(/(\d+)[대명] × ([\d,]+)원 \| ([\d,]+) \|/g)].map((hit) => hit.slice(1).map(num));
  expect(rows.map(([count]) => count)).toEqual([1, students, all]);
  rows.forEach(([count, price, total]) => expect(count * price).toBe(total));
  const total = sum(rows.map((row) => row[2]));
  expect(text).toContain(`금${total.toLocaleString("en-US")}원(금${hangulAmount(total)}원)`);
  const steps = [...text.matchAll(/^\| (\d\d:\d\d)~(\d\d:\d\d) \|/gm)];
  steps.slice(1).forEach((step, at) => expect(step[1]).toBe(steps[at][2]));
  expect(text).toContain(`${steps[0][1]}~${steps.at(-1)[2]}\n`);
});

test("수업안의 조사 자료는 지점마다 60마리이고, 단계의 시간을 더하면 45분이다", () => {
  const rows = tableWith("lesson-plan", "생물");
  const animals = rows.slice(0, 7);
  [1, 2, 3].forEach((col) => {
    expect(sum(animals.map((row) => num(row[col])))).toBe(num(rows[7][col]));
    expect(animals.filter((row) => num(row[col]) > 0)).toHaveLength(num(rows[8][col]));
  });
  expect(sum(tableWith("lesson-plan", "단계").map(([step]) => Number(/(\d+)분/.exec(step)[1])))).toBe(45);
});

test("활동지의 표에서 다시 셈한 값이 교사용 답과 같다", () => {
  const [ga, na] = tableWith("worksheet", "시간(분)").map((row) => row.slice(1).map(num));
  const steps = (row) => row.slice(1).map((one, at) => one - row[at]);
  const answer = Object.fromEntries(tableWith("worksheet", "답").map(([no, said]) => [no, said]));
  expect(answer["2-(1)"]).toBe(`가: ${steps(ga).join(", ")} / 나: ${steps(na).join(", ")}`);
  expect(ga.every((one, x) => one === 4 * x)).toBe(true);
  expect(answer["3-(2)"]).toBe(`${4 * 3.5}cm`);
  expect(answer["3-(3)"]).toBe(`${steps(na).findIndex((one) => one !== steps(na)[0])}분`);
});

test("행사 계획의 예산은 셈과 합계가 맞고, 재료와 통의 수가 만드는 양과 같다", () => {
  const rows = tableWith("event-plan", "금액(원)");
  const total = num(rows.pop()[2]);
  const parts = rows.map(([, how, won]) => {
    const [count, price] = how.split("×");
    const units = Number(/(\d+)\D*$/.exec(count)[1]);
    expect(units * num(price)).toBe(num(won));
    return num(won);
  });
  expect(sum(parts)).toBe(total);
  const kilos = rows.map(([, how]) => /(\d+)kg (\d+)/.exec(how)).filter(Boolean).map(([, each, count]) => each * count);
  const tubs = Number(/^(\d+)개/.exec(rows.find(([name]) => name === "나눔 통")[1])[1]);
  expect(sum(kilos)).toBe(tubs * 3);
  expect(fs.readFileSync(path.join(DIR, "event-plan.json"), "utf8")).toContain(`${total.toLocaleString("en-US")}원을 쓰는 것`);
});

test("단원 평가지는 점수의 합이 100이고, 정답이 표의 수로 다시 셈한 값과 같다", () => {
  const { blocks } = byId.exam.content;
  const asked = blocks.filter(({ kind, text }) => kind === "text" && text.startsWith("**") && !text.startsWith("**[")).map(({ text }) => text);
  expect(asked).toHaveLength(9);
  const full = asked.map((text) => Number(/\((\d+)점\)|_ \((\d+)점\)$/.exec(text.replace(/ {2}_+ (?=\()/, " "))[1]));
  expect(sum(full)).toBe(100);
  const [mass, volume] = tableWith("exam", "물체").map((row) => row.slice(1).map(Number));
  const density = mass.map((one, at) => one / volume[at]);
  const soluble = tableWith("exam", "온도(℃)").map((row) => row.slice(1).map(Number));
  const key = Object.fromEntries(tableWith("exam", "정답").map((row) => [row[0], row]));
  const said = (no) => asked[no - 1].split("\n")["①②③④⑤".indexOf(key[no][2]) + 1].slice(2);
  expect(said(1)).toBe(density.map((one, at) => (one < 1 ? "가나다라"[at] : "")).filter(Boolean).join(", "));
  expect(density[0]).toBeCloseTo(density[2]);
  expect(said(2)).toContain("가와 다, 밀도가 같기");
  expect(said(4)).toBe(`${soluble[1][2] - soluble[1][0]} g`);
  expect(key[6][2]).toBe(`(1) ${68 - 50} cm³ (2) ${45 / 18} g/cm³`);
  expect(key[7][2]).toBe(`${soluble[1][2] / 2} g`);
  const marks = tableWith("exam", "이렇게 썼으면");
  const of = (no) => sum(marks.filter(([one]) => one.startsWith(no)).map((row) => num(row[2])));
  expect([of("8-(1)"), of("8-(2)"), of("9-(1)"), of("9-(2)")]).toEqual([10, 8, 8, 10]);
  expect(JSON.stringify(marks)).toContain(`${60 - soluble[1][0]} g이라고`);
  expect(new Set([1, 2, 3, 4, 5].map((no) => key[no][2])).size).toBe(5);
});

test("수행평가 안내는 요소 배점의 합이 전체 점수이고, 수준마다 점수가 내려간다", () => {
  const rows = tableWith("task", "보는 것");
  expect(sum(rows.map((row) => num(row[0])))).toBe(20);
  rows.forEach((row) => {
    const points = row.slice(1).map((one) => parseInt(one.slice(2), 10));
    expect(points[0]).toBe(num(row[0]));
    expect(points[0] > points[1] && points[1] > points[2]).toBe(true);
  });
});

test("정산서는 영수증을 더하면 항목의 쓴 돈이고, 남은 돈과 비율이 맞다", () => {
  const rows = tableWith("settlement", "예산(원)").map((row) => row.slice(1, 4).map((one) => num(one) * (one.startsWith("△") ? -1 : 1)));
  const total = rows.pop();
  rows.forEach(([plan, spent, left]) => expect(plan - spent).toBe(left));
  expect([0, 1, 2].map((col) => sum(rows.map((row) => row[col])))).toEqual(total);
  const slips = tableWith("settlement", "내용").slice(0, -1);
  tableWith("settlement", "예산(원)").slice(0, 3).forEach(([, , spent, , marks]) => {
    expect(sum(slips.filter(([no]) => marks.split(" ").includes(no)).map((row) => num(row[4])))).toBe(num(spent));
  });
  expect([16 * 13500, 35 * 1500]).toEqual([num(slips[0][4]), num(slips[2][4])]);
  const lead = byId.settlement.content.blocks[0].lines.join("\n");
  expect(lead).toContain(`(${((total[1] / total[0]) * 100).toFixed(1)}%)`);
});

test("안건 설명은 오른 임차료와 더 걷는 돈이 같고, 한 해에 더 내는 돈이 맞다", () => {
  const [bus, paid, school] = tableWith("agenda", "조정안(원)").map((row) => row.slice(1).map(num));
  expect(bus).toEqual([2 * 2100000, 2 * 2324000, 448000]);
  expect(paid).toEqual([64 * 45000, 64 * 52000, 64 * 7000]);
  expect(school.slice(0, 2)).toEqual([bus[0] - paid[0], bus[1] - paid[1]]);
  const text = JSON.stringify(byId.agenda.content);
  [7000 * 10, 448000 * 10].forEach((won) => expect(text).toContain(`${won.toLocaleString("en-US")}원`));
});

test("경위서의 있었던 일은 시각 순서다", () => {
  const times = tableWith("incident", "시각").map(([at]) => at.slice(0, 5));
  expect([...times].sort()).toEqual(times);
});

test.each(ALL)("%s: 네 칸 들여 쓴 줄이 없다(화면에서 회색 코드 상자가 된다)", (id, one) => {
  one.content.blocks.forEach((block) => expect(block.markdown || "").not.toMatch(/\n {4,}\S/));
});

test("프로젝트 계획은 차시가 8개이고, 차시마다 하는 일의 시간을 더하면 45분이다", () => {
  const lessons = tableWith("project-plan", "남는 것").filter(([name]) => name.includes("차시"));
  expect(lessons.map(([name]) => num(name.split("\n")[0]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  lessons.forEach(([name, , work]) => expect([name, sum([...work.matchAll(/(\d+)분/g)].map((hit) => Number(hit[1])))]).toEqual([name, 45]));
});

test.each([
  ["중1 과학 45분 지도안 짜 줘", "lesson-plan"],
  ["교수학습과정안 만들어 줘", "lesson-plan"],
  ["광합성 쪽지시험 5문항 만들어 줘", "exam"],
  ["업무 인수인계서 써 줘", "handover"],
  ["출장비 정산 보고 써 줘", "settlement"],
  ["학부모 안내장 만들어 줘", "parent-letter"],
  ["생활지도 안내문 만들어 줘", "notice"],
  ["교육과정 안내문 써 줘", "notice"],
])("같은 서류를 부르는 다른 이름에도 견본이 붙는다: %s", (request, kind) => {
  expect(exemplarKind(request)).toBe(kind);
});

test("단원 평가지는 서술형마다 만점 답안이 있고, 그 답에 채점 단계의 수가 들어 있다", () => {
  const samples = Object.fromEntries(tableWith("exam", "만점을 받는 답의 예"));
  const steps = tableWith("exam", "이렇게 썼으면");
  expect(Object.keys(samples)).toEqual([...new Set(steps.map(([item]) => item))]);
  steps.forEach(([item, step]) => (step.replace(/\(.*?\)|(고체 |^)[AB]/g, "").match(/\d+(\.\d+)?(?! ?점)/g) || []).forEach((value) => expect(samples[item]).toContain(value)));
  expect(samples["9-(1)"]).toContain(`${60 - 32} g`);
});
