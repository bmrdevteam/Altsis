/**
 * 기본 보드 템플릿 5종과 보드 문서 템플릿 8종(#2825). DB 없이 본다.
 * 가장 중요한 시험은 「보드 템플릿이 담은 활동은 낱개 기본 보드 활동과 같다」다 — 같은 활동이 두 벌로 갈라지면 한쪽만 고쳐진다.
 * 파일이 정의로 다시 만든 것과 같은지는 templateSeedLinks.test.js가, 받기 검사와 사람 정보 모양은 templateFileDb.test.js가 본다.
 */
import { readTemplateFile } from "../../src/services/templateConverter/templateFile.js";
import { importFromTransfer } from "../../src/services/templateConverter/index.js";
import { BOARD_CHAT_ICONS } from "../../src/services/boardChatIcon.js";
import { BOARD_ROLE_GROUPS } from "../../src/services/templateConverter/board.js";
import { loadTemplateSeeds } from "../../src/services/templateSeeds.js";
import { BOARD_TEMPLATE_FILES, DOC_TEMPLATE_FILES, buildTemplateSeedFiles } from "../../scripts/lib/templateSeeds/index.js";
import { BOARD_DOCS } from "../../scripts/lib/templateSeeds/boardDocs.js";

let seeds;
const seedOf = (name) => seeds.find((one) => one.name === name).file;
const filesOf = (kind) => seeds.filter((one) => one.file.kind === kind).map((one) => one.file);
const titles = (list) => list.map((one) => one.title);
const copy = (value) => JSON.parse(JSON.stringify(value));

beforeAll(async () => {
  seeds = await loadTemplateSeeds();
});

describe("보드 템플릿 5종", () => {
  test("이슈가 정한 활동과 문서를 담는다", () => {
    expect(BOARD_TEMPLATE_FILES.map((name) => [seedOf(name).title, titles(seedOf(name).payload.activities), titles(seedOf(name).payload.posts)])).toEqual([
      ["학급 보드", ["주간 성찰 일지", "상담 예약", "조퇴 신청", "외출 신청"], ["학급 규칙", "주간 안내"]],
      ["프로젝트 수업 보드", ["프로젝트 활동 일지", "주차별 자기평가", "주차별 활동 보고", "토론 활동지"], ["프로젝트 안내", "평가 기준"]],
      ["교무 행정 보드", ["기안", "휴가 신청", "출장 신청", "강의실 신청", "기자재 신청"], ["업무 안내"]],
      ["동아리 보드", ["방과후 활동 신청", "프로젝트 활동 일지"], ["동아리 소개", "활동 규칙"]],
      ["독서·글쓰기 보드", ["읽기 점검표", "필기·정리 노트", "자기 이해 보고서"], ["읽을거리 목록"]],
    ]);
  });

  test("담은 활동은 낱개 기본 보드 활동의 본문과 같다(두 벌이 아니다)", () => {
    const single = new Map(filesOf("boardActivity").map((file) => [file.title, file.payload]));
    for (const name of BOARD_TEMPLATE_FILES) {
      for (const activity of seedOf(name).payload.activities) expect([name, activity.title, activity]).toEqual([name, activity.title, single.get(activity.title)]);
    }
  });

  test("낱개 활동을 고치면 다시 만든 보드 템플릿도 따라 바뀌고, 없는 활동 이름은 만들 때 떨어진다", () => {
    const files = seeds.map((one) => copy(one.file));
    const pack = seedOf("pack-project-school-high.json");
    files.find((file) => file.kind === "boardActivity" && file.title === "기안").payload.description = "고친 설명";
    expect(buildTemplateSeedFiles(pack, files)["boards-staff.json"].payload.activities[0].description).toBe("고친 설명");
    expect(() => buildTemplateSeedFiles(pack, files.filter((file) => file.title !== "기안"))).toThrow(/교무 행정 보드.*기안/);
  });

  test("설명이 있고 보드마다 색이 다르다. 색·아이콘·역할 묶음은 변환기가 받는 값이고 사람·학기 연결·커버 그림이 없다", () => {
    const boards = BOARD_TEMPLATE_FILES.map(seedOf);
    expect(new Set(boards.map((file) => file.payload.coverColor)).size).toBe(boards.length);
    for (const file of boards) {
      const { payload } = file;
      expect([file.title, file.description.length > 10, file.description, payload.name]).toEqual([file.title, true, payload.description, file.title]);
      expect(payload.coverColor).toMatch(/^#[0-9a-f]{6}$/);
      expect(BOARD_CHAT_ICONS).toContain(payload.chatIcon);
      for (const key of ["members", "writers"]) expect(Object.keys(payload[key])).toEqual(["groups"]);
      expect(Object.keys(payload.members.groups)).toEqual([...BOARD_ROLE_GROUPS]);
      for (const key of ["scope", "season", "coverImage", "creator", "altBoardRole"]) expect(payload).not.toHaveProperty(key);
      // 첫 문서만 고정한다.
      expect(payload.posts.map((post) => post.isPinned)).toEqual(payload.posts.map((_, index) => index === 0));
    }
    // 학교의 역할 전체를 멤버로 켜는 것은 교무 행정 보드뿐이다(학급·수업·동아리 보드는 사람을 골라 넣는다).
    const open = boards.filter((file) => Object.values(file.payload.members.groups).some(Boolean));
    expect(open.map((file) => [file.title, file.payload.boardType, file.payload.members.groups])).toEqual([["교무 행정 보드", "official", { manager: true, teacher: true, student: false, parent: false }]]);
  });

  test("적용할 때의 받기 검사를 거치면 활동은 초안이 되고 문서 틀은 글자까지 그대로다", () => {
    for (const name of BOARD_TEMPLATE_FILES) {
      const { kind, payload } = readTemplateFile(seedOf(name));
      const received = importFromTransfer(kind, payload, {});
      expect(received.board).toMatchObject({ name: seedOf(name).title, scope: "school", boardMode: "alt" });
      expect(received.activities).toHaveLength(seedOf(name).payload.activities.length);
      expect(received.posts.map(({ title, content, category }) => ({ title, content, category }))).toEqual(seedOf(name).payload.posts.map(({ title, content, category }) => ({ title, content, category })));
    }
  });
});

describe("보드 문서 템플릿 8종", () => {
  test("이슈가 정한 여덟 가지이고, 저마다 설명과 문서 분류가 있다", () => {
    const docs = DOC_TEMPLATE_FILES.map(seedOf);
    expect(titles(docs).sort()).toEqual(["주간 안내 (가정통신)", "주간 회의록", "수업 안내문", "프로젝트 계획서", "현장체험학습 안내", "학부모 상담 기록", "학급 규칙", "행사 계획서"].sort());
    for (const file of docs) expect([file.title, file.description.length > 10, typeof file.payload.category, file.payload.isPinned]).toEqual([file.title, true, "string", false]);
  });

  test("보드 템플릿에 담긴 같은 이름의 문서는 문서 템플릿과 같은 틀이다", () => {
    const single = new Map(filesOf("boardPost").map((file) => [file.payload.title, file.payload]));
    const shared = BOARD_TEMPLATE_FILES.flatMap((name) => seedOf(name).payload.posts).filter((post) => single.has(post.title));
    expect(titles(shared)).toEqual(["학급 규칙", "주간 안내"]);
    for (const post of shared) expect({ ...post, isPinned: false }).toEqual(single.get(post.title));
  });
});

describe("문서 틀", () => {
  const docs = Object.values(BOARD_DOCS);
  const linesOf = (doc) => doc.content.split("\n");

  test("문서 틀 14개는 모두 쓰인다(문서 템플릿 8, 보드에만 담긴 것 6)", () => {
    const used = new Set([...filesOf("boardPost").map((file) => file.payload.title), ...filesOf("board").flatMap((file) => titles(file.payload.posts))]);
    expect([docs.length, titles(docs).filter((title) => !used.has(title))]).toEqual([14, []]);
    expect(new Set(titles(docs)).size).toBe(docs.length);
  });

  test.each(Object.entries(BOARD_DOCS))("%s: 편집기가 저장하는 마크다운 모양이다(머리말, 이름표 목록, 파이프 표뿐)", (_key, doc) => {
    const lines = linesOf(doc);
    // 줄은 넷 가운데 하나다: 빈 줄, 머리말, 이름표만 있는 목록 줄, 표의 줄
    const kindOf = (line) => (line === "" ? "blank" : /^## \S/.test(line) ? "head" : /^- \S.*:$/.test(line) ? "label" : /^\| .* \|$/.test(line) ? "table" : "other");
    expect(lines.filter((line) => kindOf(line) === "other")).toEqual([]);
    expect(kindOf(lines[0])).toBe("head");
    // 편집기는 끝에 줄 바꿈을 두지 않고, 표로 끝난 문서에는 빈 문단을 붙인다. 블록 사이는 빈 줄 하나다.
    expect(["blank", "table"]).not.toContain(kindOf(lines[lines.length - 1]));
    expect(doc.content).not.toMatch(/\n\n\n/);
    lines.forEach((line, index) => {
      const [here, next] = [kindOf(line), kindOf(lines[index + 1] ?? "")];
      if (here === "head") expect([line, next]).toEqual([line, "blank"]);
      if (here === "table" || here === "label") expect([line, [here, "blank"].includes(next)]).toEqual([line, true]);
    });
    // 표: 머리 줄 다음이 구분 줄이고, 줄마다 칸 수가 같다.
    const cellsOf = (line) => line.slice(2, -2).split(" | ");
    lines.forEach((line, index) => {
      if (kindOf(line) !== "table" || kindOf(lines[index - 1] ?? "") === "table") return;
      const rows = [];
      for (let at = index; kindOf(lines[at] ?? "") === "table"; at += 1) rows.push(cellsOf(lines[at]));
      expect(rows.length).toBeGreaterThan(2);
      expect(rows[1].every((cell) => cell === "---")).toBe(true);
      expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    });
  });

  test("채울 자리뿐이다: 긴 글, 숫자(날짜·연락처), 꺾쇠, 그림·링크가 없다", () => {
    for (const doc of docs) {
      expect([doc.title, doc.content.length < 700]).toEqual([doc.title, true]);
      expect([doc.title, doc.content.match(/[0-9<>]|!\[|\]\(|https?:/g)]).toEqual([doc.title, null]);
      for (const line of linesOf(doc)) expect([line, line.replace(/\|/g, "").trim().length <= 60 || line.startsWith("|")]).toEqual([line, true]);
    }
  });
});
