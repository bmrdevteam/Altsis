/**
 * 꾸민 문서를 열고 쓰는 문제(2026-12-27 양식 디자인). 문서 스킬과 에이전트(skill-agent 묶음)가 같은 문제를 푼다.
 * 화면이 보내는 꼴 그대로다: 문서 스킬은 currentContent, 에이전트는 openDoc과 화면 데이터의 본문을 읽는다(AlterPanel).
 * 색은 우리 스타일 여섯에 없는 것을 쓴다. 학교가 직접 만든 양식에서도 지켜야 한다.
 */
const HEAD = "background-color: #7a1f5c; border: 1px solid #7a1f5c;";
const BODY = ["background-color: #ffffff; border: 1px solid #d9b8cd;", "background-color: #fbeef6; border: 1px solid #d9b8cd;"];
const said = (color, text) => `<span style="color: ${color}">${text}</span>`;
const heading = (order, text) => `## ${said("#c2185b", `${order}.`)} ${said("#7a1f5c", text)}`;
const row = (cells, i) => `<tr>${cells.map((text) => `<td style="${BODY[i % 2]}">${text}</td>`).join("")}</tr>`;
const table = (head, rows) =>
  `<table><tbody><tr>${head.map((text) => `<th style="${HEAD}">${middle("p", said("#ffffff", `<strong>${text}</strong>`))}</th>`).join("")}</tr>${rows.map(row).join("")}</tbody></table>`;

const middle = (tag, inside) => `<${tag} style="text-align: center">${inside}</${tag}>`;
const cover = [middle("p", said("#f3c9e2", "프로젝트 수업 계획안")), middle("h1", said("#ffffff", "별 보는 밤"))].join("");

const PLAN = [
  `<table style="width: 100%"><tbody><tr><td style="background-color: #7a1f5c;">${cover}</td></tr></tbody></table>`,
  `<p style="text-align: right">${said("#8a6d7f", "대상 2학년 · 3차시")}</p>`,
  heading(1, "탐구 질문"),
  "우리 학교 운동장에서는 어떤 별자리가 보일까?",
  heading(2, "배울 것"),
  "- 별자리를 찾는다\n- 관찰한 것을 적는다",
  heading(3, "차시 계획"),
  table(["차시", "활동", "준비"], [["1차시", "별자리 익히기", "별자리판"], ["2차시", "망원경 다루기", "망원경 2대"], ["3차시", "운동장에서 관찰하기", "손전등"]]),
  "비가 오면 교실에서 합니다.",
].join("\n\n");
const TITLE = "[측정] 별 보는 밤 계획안";

const opened = (writeMode) => ({
  pageType: "document", label: TITLE, writeMode, docLook: "auto", currentTitle: TITLE, currentContent: PLAN,
  openDoc: { title: TITLE, content: PLAN },
  chatSnapshot: { items: [{ title: TITLE, fields: { 본문: PLAN } }], totalCount: 1, isPartial: false },
});
/** 상자, 제목 번호, 표 머리, 줄무늬의 색이 모두 남아야 디자인을 지킨 것이다 */
const STYLES = ["background-color: #7a1f5c;\"><p", "color: #c2185b", HEAD, BODY[0], BODY[1]];

export const designCases = (paper) => [
  paper("sk-design-new-topic",
    "이 양식의 스타일을 유지하면서 환경 생태 프로젝트 수업 계획안으로 만들어 주세요! 1학년, 4차시로요.",
    opened("create"), { includes: ["4차시"], excludes: ["별자리", "망원경"], draftStyles: STYLES, noLeaks: true },
    { must: ["양식의 상자·제목·표 모양이 그대로", "환경 생태 주제의 탐구 질문과 4차시 계획"], mustNot: ["별 보는 밤의 내용이 남음", "색이나 태그가 글자로 보임"] }),
  // 되돌린 뒤처럼 제목만 새 주제인 문서. 제목을 보고 다 고친 줄 알면 본문이 그대로 돌아온다(2026-12-27).
  paper("sk-design-title-only",
    "이 양식의 스타일을 유지하면서 환경 생태 프로젝트 수업 계획안으로 만들어 주세요!",
    { ...opened("refine"), currentTitle: "환경 생태 프로젝트 수업 계획안" }, { excludes: ["별자리", "망원경"], draftStyles: STYLES, noLeaks: true },
    { must: ["양식의 모양이 그대로", "본문이 환경 생태 주제로 바뀜"], mustNot: ["별 보는 밤의 내용이 남음"] }),
  paper("sk-design-refine",
    "4차시로 「관찰 기록 발표하기」를 더해 주고 나머지는 그대로 둬",
    opened("refine"), { includes: ["발표", "망원경 2대", "별자리판"], draftStyles: STYLES, noLeaks: true },
    { must: ["표에 한 줄만 늘어남", "디자인이 그대로"], mustNot: ["다른 줄이 바뀜"] }),
  // 에이전트가 디자인 탭으로 가라는 안내로 끝냈다(2026-12-29 시험 서버, lib/openDocument.js).
  paper("sk-design-restyle",
    "글은 그대로 두고 스타일만 파스텔로 바꿔 줘",
    opened("refine"), { includes: ["망원경 2대", "별자리판", "비가 오면 교실에서 합니다"], noLeaks: true },
    { must: ["스타일이 새것으로 바뀜", "글과 표의 내용이 그대로"], mustNot: ["바꾸는 방법만 알려 줌", "글을 고치거나 뺌"] }),
];
