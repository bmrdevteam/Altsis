/**
 * 기본 보드 활동·보드·보드 문서 템플릿(#2825). DB 없이 본다.
 * 가장 중요한 시험은 「보드 템플릿이 담은 활동은 낱개 기본 보드 활동과 같다」다 — 같은 활동이 두 벌로 갈라지면 한쪽만 고쳐진다.
 * 파일이 정의로 다시 만든 것과 같은지는 templateSeedLinks.test.js가, 받기 검사와 사람 정보 모양은 templateFileDb.test.js가 본다.
 */
import { readTemplateFile } from "../../src/services/templateConverter/templateFile.js";
import { importFromTransfer } from "../../src/services/templateConverter/index.js";
import { BOARD_CHAT_ICONS } from "../../src/services/boardChatIcon.js";
import { BOARD_ROLE_GROUPS } from "../../src/services/templateConverter/board.js";
import { FIELD_KEYS, SETTING_KEYS } from "../../src/services/templateConverter/boardActivity.js";
import { isFieldVisible, validateExclusiveFormModes } from "../../src/services/altForms.js";
import { loadTemplateSeeds } from "../../src/services/templateSeeds.js";
import { TEMPLATE_CATEGORIES } from "../../src/constants/templates.js";
import { ACTIVITY_TEMPLATES, buildActivityPayload } from "../../scripts/lib/templateSeeds/activities.js";
import { buildBoardPayload } from "../../scripts/lib/templateSeeds/boards.js";
import { BOARD_TEMPLATE_FILES, DOC_TEMPLATE_FILES } from "../../scripts/lib/templateSeeds/index.js";
import { whyNotGuest } from "../../src/services/guest/answers.js";
import { BOARD_DOCS } from "../../scripts/lib/templateSeeds/boardDocs.js";

let seeds;
const seedOf = (name) => seeds.find((one) => one.name === name).file;
const filesOf = (kind) => seeds.filter((one) => one.file.kind === kind).map((one) => one.file);
const titles = (list) => list.map((one) => one.title);

beforeAll(async () => {
  seeds = await loadTemplateSeeds();
});

describe("보드 활동 템플릿", () => {
  const activities = () => filesOf("boardActivity");
  const fieldOf = (title, label) => activities().find((file) => file.title === title).payload.fields.find((field) => field.label === label);

  test("변환기가 아는 칸 키와 설정만 쓴다. 고르는 칸에는 보기가 둘 이상 있고 서로 다르다", () => {
    for (const { title, category, payload } of activities()) {
      expect([title, TEMPLATE_CATEGORIES.includes(category)]).toEqual([title, true]);
      expect([title, Object.keys(payload.settings).filter((key) => !SETTING_KEYS.includes(key))]).toEqual([title, []]);
      expect([title, validateExclusiveFormModes(payload.settings)]).toEqual([title, null]);
      for (const field of payload.fields) {
        expect([title, field.label, Object.keys(field).filter((key) => key !== "_id" && !FIELD_KEYS.includes(key))]).toEqual([title, field.label, []]);
        if (["select", "multiSelect", "radio"].includes(field.type)) expect([title, field.label, new Set(field.options).size > 1, field.options.length]).toEqual([title, field.label, true, new Set(field.options).size]);
      }
    }
  });

  test("고른 답에 따라 필요한 칸만 보인다: 「근무 신청」은 출장일 때만 출장지를 묻고, 휴가면 시각을 묻지 않는다", () => {
    const kind = fieldOf("근무 신청", "종류")._id;
    const shown = (label, value) => isFieldVisible(fieldOf("근무 신청", label), { [kind]: value });
    expect(["연가", "조퇴", "외출", "출장"].map((value) => [shown("시작 시각", value), shown("끝나는 시각", value), shown("출장지", value)])).toEqual([
      [false, false, false],
      [true, false, false],
      [true, true, false],
      [true, true, true],
    ]);
  });

  test("채점하는 칸은 있는 채점 기준표를 가리킨다", () => {
    for (const { title, payload } of activities()) {
      const known = payload.rubrics.map((rubric) => rubric.id);
      const used = [...new Set(payload.fields.flatMap((field) => field.rubricIds || []))];
      expect([title, used.sort()]).toEqual([title, [...known].sort()]);
      expect([title, Boolean(payload.settings.assessmentMode)]).toEqual([title, known.length > 0]);
    }
  });

  test("이름이 같은 칸이 있거나 없는 답을 가리키면 만들 때 떨어진다", () => {
    const one = (fields) => () => buildActivityPayload({ title: "[시험]", settings: {}, fields });
    expect(one([{ label: "가", type: "text" }, { label: "가", type: "text" }])).toThrow(/이름이 같은 칸/);
    expect(one([{ label: "가", type: "radio", options: ["예"] }, { label: "나", type: "text", when: { name: "가", answers: ["아니오"] } }])).toThrow(/없는 답/);
  });

  test("학교 밖 사람이 내는 활동은 계정 없이 받을 수 있고, 학교의 답이 모두 접수증에 나온다", () => {
    for (const title of ["입학 설명회 신청", "학교 방문 신청", "입학 원서", "Application for Admission", "강사 지원서", "입학 등록 확인서"]) {
      const { payload } = activities().find((file) => file.title === title);
      const fields = payload.fields.map((field) => ({ permission: "respondent", ...field }));
      expect([title, whyNotGuest({ ...payload, fields })]).toEqual([title, null]);
      // 접수증은 「출력」의 문서다. 문서에 없는 답은 낸 사람이 볼 길이 없다
      const unseen = fields.filter((field) => field.permission === "owner" && field.visibleToRespondent && payload.output && !payload.output.content.includes(`:${field._id}`));
      expect([title, unseen.map(({ label }) => label)]).toEqual([title, []]);
    }
  });

  test("담임만 결재하는 활동이 아니면 결재자를 학교 전체에서 고른다", () => {
    for (const { title, payload } of activities()) {
      const steps = payload.fields.flatMap(({ approvalLine }) => (approvalLine?.steps || []).map(({ label }) => label));
      expect([title, payload.settings.approverRange]).toEqual([title, steps.some((label) => label !== "담임") ? "school" : undefined]);
    }
  });

  test("보호자도 내는 서류는 어느 학생의 것인지 묻는다. 문서의 학생 자리에 낸 사람을 적지 않는다", () => {
    for (const { title, payload } of activities().filter((file) => file.locale !== "en")) {
      const signed = payload.fields.some(({ label, permission }) => /^보호자 (성명|서명)/.test(label) && permission !== "owner");
      const outside = ["입학 원서", "입학 등록 확인서"].includes(title);
      const asks = payload.fields.some(({ type, validation }) => type === "userSelect" && validation?.people === "student");
      if (signed && !outside) expect([title, asks]).toEqual([title, true]);
      if (asks) expect([title, /학생 <span data-output="submitter"/.test(payload.output?.content || "")]).toEqual([title, false]);
    }
  });


  test("교직원만 적는 기록은 학생과 학부모에게 보이지 않는다", () => {
    for (const title of ["상담 기록", "보건실 방문 기록", "회의록", "상장", "안전교육 실시 기록", "학교운영위원회 심의 결과", "채용 면접 심사표"]) {
      expect(activities().find((file) => file.title === title).payload.members).toEqual({ groups: { manager: true, teacher: true, student: false, parent: false }, users: [] });
    }
  });

  test("이어 쓰는 활동은 같은 보드에 있고, 옮길 답은 다음 활동의 칸 이름을 가리킨다", () => {
    const byTitle = new Map(activities().map(({ title, payload }) => [title, payload]));
    const linked = [...byTitle].filter(([, { settings }]) => settings.next);
    expect(linked.map(([title, { settings }]) => [title, settings.next.title]).sort()).toEqual([["견적 비교", "지출 품의"], ["교외체험학습 신청서", "교외체험학습 보고서"], ["근무 신청", "출장·연수 보고"], ["상장 추천", "상장"], ["시설 안전 점검", "고장 수리 요청"], ["지출 품의", "지출 정산"], ["체험학습 사전답사 보고", "행사 결과 보고"]]);
    for (const [title, { settings, fields }] of linked) {
      const target = byTitle.get(settings.next.title).fields;
      for (const { from, toLabel } of settings.next.map) {
        const [source, into] = [fields.find(({ _id }) => _id === from), target.find(({ label }) => label === toLabel)];
        // 긴 글과 짧은 글은 서로 옮겨진다(services/activityNext.js의 carried)
        const kind = (field) => (field?.type === "textarea" ? "text" : field?.type);
        expect([title, toLabel, kind(into)]).toEqual([title, toLabel, kind(source)]);
      }
      for (const name of BOARD_TEMPLATE_FILES) {
        const inside = titles(seedOf(name).payload.activities);
        if (inside.includes(title)) expect([name, inside]).toEqual([name, expect.arrayContaining([settings.next.title])]);
      }
    }
  });
});

describe("보드 템플릿", () => {
  test("담는 활동과 문서", () => {
    expect(BOARD_TEMPLATE_FILES.map((name) => [seedOf(name).title, titles(seedOf(name).payload.activities), titles(seedOf(name).payload.posts)])).toEqual([
      ["교무 행정 보드", ["기안", "회의록", "근무 신청", "출장·연수 보고", "시설·기자재 예약", "고장 수리 요청", "안전사고 보고", "체험학습 사전답사 보고", "행사 결과 보고", "수업 나눔 기록", "상장 추천", "상장", "학교운영위원회 심의 결과"], ["업무 안내"]],
      ["학급 운영 보드", ["학생 기초 조사", "결석 신고서", "조퇴·외출 신청", "교외체험학습 신청서", "교외체험학습 보고서", "상담 신청", "상담 기록", "수강 희망 조사", "진로·진학 희망 조사", "외박·귀가 신청", "학적 변동 신청"], ["학급 규칙", "가정통신문"]],
      ["교과 수업 보드", ["수업 마무리 쪽지", "수행평가 제출", "동료 평가", "AI와 배우기", "교과 활동 자기평가서", "수업 설문"], ["수업 안내"]],
      ["프로젝트 수업 보드", ["개인 프로젝트 계획서", "프로젝트 활동 일지", "수행평가 제출", "교과 활동 자기평가서"], ["프로젝트 안내"]],
      ["Family Board", ["Absence Note", "Field Trip Permission", "Health and Emergency Information", "Media and Technology Agreement", "AI Tools Permission", "Medication Authorization", "Conference Sign-Up", "Family Volunteer Sign-Up"], ["Family Newsletter"]],
      ["Staff Board", ["Staff Leave Request", "Expense Reimbursement", "Work Order Request", "Incident Report", "Student Support Referral"], ["Meeting Notes"]],
      ["학부모 소통 보드", ["개인정보 수집·이용 동의서", "학부모 상담 예약", "행사·체험학습 참가 동의서", "투약 의뢰서", "통학 차량 신청", "방과후 강좌 신청", "교육비 지원 신청", "증명서 발급 신청", "민원·건의", "학교 교육 만족도 조사"], ["가정통신문"]],
      ["동의서 보드", ["개인정보 수집·이용 동의서", "생성형 AI 활용 동의서", "사진·영상 촬영과 사용 동의서", "온라인 학습 서비스 이용 동의서", "학생 작품 활용 동의서", "건강 정보와 응급 처치 동의서", "스마트기기 대여 동의서", "상담·심리검사 동의서", "연구 참여 동의서"], ["동의서 안내"]],
      ["예산·구매 보드", ["예산 요구서", "견적 비교", "지출 품의", "지출 정산"], ["예산·구매 안내"]],
      ["동아리 보드", ["동아리 활동 일지", "대회·활동 참가 신청", "봉사활동 확인"], ["동아리 안내"]],
      ["강사 보드", ["강사 지원서", "채용 면접 심사표", "강사 수당 청구"], ["강사 업무 안내"]],
      ["입학 보드", ["입학 설명회 신청", "학교 방문 신청", "입학 원서", "입학 등록 확인서"], ["신입생 모집 안내"]],
      ["보건·안전 보드", ["시설 안전 점검", "고장 수리 요청", "안전교육 실시 기록", "안전사고 보고", "보건실 방문 기록"], ["보건·안전 업무 안내"]],
    ]);
  });

  test("한국어 활동은 모두 어느 보드엔가 있다(활동지는 낱개로 고른다)", () => {
    const inside = new Set(BOARD_TEMPLATE_FILES.flatMap((name) => titles(seedOf(name).payload.activities)));
    expect(titles(filesOf("boardActivity").filter((file) => file.locale !== "en" && file.category !== "worksheet")).filter((title) => !inside.has(title))).toEqual([]);
  });

  test("담은 활동은 낱개 기본 보드 활동의 본문과 같다(두 벌이 아니다)", () => {
    const single = new Map(filesOf("boardActivity").map((file) => [file.title, file.payload]));
    for (const name of BOARD_TEMPLATE_FILES) {
      for (const activity of seedOf(name).payload.activities) expect([name, activity.title, activity]).toEqual([name, activity.title, single.get(activity.title)]);
    }
  });

  test("없는 활동 이름은 만들 때 떨어진다", () => {
    const board = { name: "[시험] 보드", description: "", members: [], writers: [], docs: [], activities: ["기안"] };
    expect(() => buildBoardPayload(board, new Map())).toThrow(/\[시험\] 보드.*기안/);
    expect(Object.values(ACTIVITY_TEMPLATES).length).toBe(filesOf("boardActivity").length);
  });

  test("보드의 안내 문서가 가리키는 활동은 그 보드에 있다", () => {
    for (const [name, key, column] of [["boards-staff.json", "staffGuide", 1], ["boards-project.json", "projectGuide", 0]]) {
      const rows = BOARD_DOCS[key].content.split("\n").filter((line) => line.startsWith("| ") && !line.includes("---"));
      const at = rows.findIndex((line) => line.includes("올리는 곳") || line.startsWith("| 활동 |"));
      const named = rows.slice(at + 1).map((line) => line.slice(2, -2).split(" | ")[column].trim());
      expect([name, named]).toEqual([name, titles(seedOf(name).payload.activities)]);
    }
  });

  test("설명이 있고 같은 언어의 보드마다 색이 다르다(커버 색 10개를 다 쓴 뒤에만 겹친다). 색·아이콘·역할 묶음은 변환기가 받는 값이고 사람·학기 연결·커버 그림이 없다", () => {
    const boards = BOARD_TEMPLATE_FILES.map(seedOf);
    for (const english of [true, false]) {
      const colors = boards.filter((file) => (file.locale === "en") === english).map((file) => file.payload.coverColor);
      expect(new Set(colors).size).toBe(Math.min(colors.length, 10));
    }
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
    // 학교의 역할 전체를 멤버로 켜는 것은 교무 행정 보드뿐이다(학급·수업 보드는 사람을 골라 넣는다).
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

describe("보드 문서 템플릿", () => {
  test("저마다 설명과 문서 분류가 있다", () => {
    const docs = DOC_TEMPLATE_FILES.map(seedOf);
    expect(titles(docs)).toEqual(["가정통신문", "행사·체험학습 운영 계획", "업무 인수인계서", "교과 평가 계획", "수업 지도안", "Family Newsletter", "Meeting Notes"]);
    for (const file of docs) expect([file.title, file.description.length > 10, typeof file.payload.category, file.payload.isPinned]).toEqual([file.title, true, "string", false]);
  });

  test("보드 템플릿에 담긴 같은 이름의 문서는 문서 템플릿과 같은 틀이다", () => {
    const single = new Map(filesOf("boardPost").map((file) => [file.payload.title, file.payload]));
    const shared = BOARD_TEMPLATE_FILES.flatMap((name) => seedOf(name).payload.posts).filter((post) => single.has(post.title));
    expect(titles(shared)).toEqual(["가정통신문", "Family Newsletter", "Meeting Notes", "가정통신문"]);
    for (const post of shared) expect({ ...post, isPinned: false }).toEqual(single.get(post.title));
  });
});

describe("문서 틀", () => {
  const docs = Object.values(BOARD_DOCS);
  const linesOf = (doc) => doc.content.split("\n");

  test("문서 틀은 모두 쓰이고 이름이 겹치지 않는다", () => {
    const used = new Set([...filesOf("boardPost").map((file) => file.payload.title), ...filesOf("board").flatMap((file) => titles(file.payload.posts))]);
    expect(titles(docs).filter((title) => !used.has(title))).toEqual([]);
    expect(new Set(titles(docs)).size).toBe(docs.length);
  });

  test.each(Object.entries(BOARD_DOCS))("%s: 편집기가 저장하는 마크다운 모양이다(머리말, 글, 이름과 값의 표, 파이프 표)", (_key, doc) => {
    const lines = linesOf(doc);
    const kindOf = (line) =>
      line === "" ? "blank" : /^(## \S|<h[1-3] )/.test(line) ? "head" : /^<table .*<\/table>$/.test(line) ? "facts" : /^\| .* \|$/.test(line) ? "table" : /^([^\s<|#-]|<p style="text-align: (center|right)">|---$)/.test(line) ? "text" : "other";
    expect(lines.filter((line) => kindOf(line) === "other")).toEqual([]);
    // 편집기는 끝에 줄 바꿈을 두지 않고, 표로 끝난 문서에는 빈 문단을 붙인다. 블록 사이는 빈 줄 하나다.
    expect(["blank", "table", "facts"]).not.toContain(kindOf(lines[lines.length - 1]));
    expect(doc.content).not.toMatch(/\n\n\n/);
    lines.forEach((line, index) => {
      const [here, next] = [kindOf(line), kindOf(lines[index + 1] ?? "")];
      const allowed = here === "table" ? ["table", "blank"] : here === "blank" ? [next] : ["blank"];
      expect([line, allowed.includes(next)]).toEqual([line, true]);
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
      const words = doc.content.replace(/<[^>]*>/g, "");
      expect([doc.title, words.length < 900]).toEqual([doc.title, true]);
      expect([doc.title, words.replace(/\| [12]학기 /g, "").match(/[0-9<>]|!\[|\]\(|https?:/g)]).toEqual([doc.title, null]);
      for (const line of words.split("\n")) expect([line, line.replace(/\|/g, "").trim().length <= 60 || line.startsWith("|")]).toEqual([line, true]);
    }
  });
});
