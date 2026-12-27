/**
 * 꾸민 양식 하나. 샘플 여섯 스타일(frontend components/samples)에 없는 색과 짜임을 일부러 쓴다: 디자인 지키기는 어떤 양식에서도 돼야 한다.
 */
const cell = (style, text, tag = "td") => `<${tag} style="${style}">${text}</${tag}>`;
const HEAD = "background-color: #7a1f5c; border: 1px solid #7a1f5c;";
const ODD = "background-color: #ffffff; border: 1px solid #d9b8cd;";
const EVEN = "background-color: #fbeef6; border: 1px solid #d9b8cd;";
const said = (color, text) => `<span style="color: ${color}">${text}</span>`;
const plan = (style, rows) => rows.map((cells) => `<tr>${cells.map((text) => cell(style(rows.indexOf(cells)), text)).join("")}</tr>`).join("");

export const COVER = `<table style="width: 100%"><tbody><tr>${cell("background-color: #7a1f5c;", `<p style="text-align: center">${said("#f3c9e2", "동아리 계획")}</p><h1 style="text-align: center">${said("#ffffff", "별 보는 밤")}</h1>`)}</tr></tbody></table>`;
export const HEADING = (order, text) => `## ${said("#c2185b", `${order}.`)} ${said("#7a1f5c", text)}`;
export const SCHEDULE = (rows) =>
  `<table><tbody><tr>${["차시", "활동"].map((text) => cell(HEAD, `<p style="text-align: center">${said("#ffffff", `<strong>${text}</strong>`)}</p>`, "th")).join("")}</tr>${plan((i) => (i % 2 ? EVEN : ODD), rows)}</tbody></table>`;

export const DESIGNED = [
  COVER,
  `<p style="text-align: right">${said("#8a6d7f", "과학부")}</p>`,
  HEADING(1, "목표"),
  "- 별자리를 찾는다\n- 관찰을 적는다",
  HEADING(2, "일정"),
  SCHEDULE([["1차시", "별자리 익히기"], ["2차시", "망원경 다루기"], ["3차시", "운동장에서 관찰"]]),
  "비가 오면 교실에서 합니다.",
].join("\n\n");

/** 디자인을 읽은 모델이 새 내용으로 쓴 답. 번호마다 글만 있다 */
export const WRITTEN = [
  "[[1]]\n동아리 계획<br>물길 따라 걷기",
  "[[2]]\n환경부",
  "[[3]]\n## 1. 배울 것",
  "[[4]]\n- 하천의 생물을 찾는다\n- 물의 맑기를 잰다\n- 지도에 적는다",
  "[[5]]\n## 2. 차례",
  "[[6]]\n| 차시 | 활동 |\n| --- | --- |\n| 1차시 | 하천 걷기 |\n| 2차시 | 물 떠 보기 |\n| 3차시 | 지도 그리기 |\n| 4차시 | 발표하기 |",
  "[[3]]\n## 3. 준비물",
  "[[7]]\n장화를 가져옵니다.",
].join("\n\n");
