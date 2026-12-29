import { expectCardSaid } from "./helpers/cardSaid.js";
import createActivity from "../defs/createActivity.tool.js";
import { editPath } from "../lib/screenPaths.js";
import { activityBody, activityCardSummary, specIssue } from "../lib/activitySpec.js";
import { pickBoard } from "../lib/boardTargets.js";
import { callController } from "../lib/controllerCall.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };
const board = (id, name) => ({ _id: id, name });
const science = board("b".repeat(24), "2학년 과학");
const homeroom = board("c".repeat(24), "3반 담임");

const quiz = {
  title: "광합성 확인 퀴즈",
  kind: "quiz",
  questions: [
    { label: "광합성이 일어나는 곳은?", type: "radio", options: ["엽록체", "미토콘드리아", "핵"], answer: "엽록체", points: 5 },
    { label: "광합성에 필요한 것을 모두 고르세요", type: "multiSelect", options: ["빛", "물", "이산화탄소", "산소"], answer: ["빛", "물", "이산화탄소"] },
    { label: "오늘 배운 점을 한 줄로", type: "text" },
  ],
  closeAt: "2026-12-18",
};

describe("활동 명세 검사: 코드로 확인할 수 있는 것은 모델이 다시 쓰게 한다", () => {
  test("맞는 퀴즈는 통과", () => {
    expect(specIssue(quiz)).toBe("");
  });

  test("보기에 없는 정답, 정답 없는 채점 문항, 보기 없는 고르기 문항을 잡는다", () => {
    const wrong = { ...quiz, questions: [{ ...quiz.questions[0], answer: "엽록소" }] };
    expect(specIssue(wrong)).toMatch(/1번 문항 정답 「엽록소」가 보기에 없습니다/);
    const missing = { ...quiz, questions: [{ ...quiz.questions[0], answer: undefined }] };
    expect(specIssue(missing)).toMatch(/정답이 없습니다/);
    const bare = { title: "설문", questions: [{ label: "좋아하는 과목", type: "radio", options: ["과학"] }] };
    expect(specIssue(bare)).toMatch(/보기가 1개입니다/);
    const empty = { title: "설문", questions: [{ label: "문항 1", type: "radio", options: ["보기 1", "보기 2"] }] };
    expect(specIssue(empty)).toMatch(/빈 틀입니다/);
    const backwards = { ...quiz, openAt: "2026-12-20", closeAt: "2026-12-18" };
    expect(specIssue(backwards)).toMatch(/시작 시각이 마감 시각보다 앞서야/);
  });

  test("화면의 활동 초안과 같은 정규화로 저장 본문을 만든다(비공개, 퀴즈 채점 값)", () => {
    const body = activityBody(quiz);
    expect(body.isDraft).toBe(true);
    expect(body.settings.quizMode).toBe(true);
    expect(body.fields).toHaveLength(3);
    expect(body.fields[0]).toMatchObject({ type: "radio", correctAnswer: "엽록체", points: 5 });
    // 배점을 말하지 않은 채점 문항은 1점(0점이면 채점에서 빠진다).
    expect(body.fields[1]).toMatchObject({ correctAnswer: ["빛", "물", "이산화탄소"], points: 1 });
    expect(body.fields[2].points).toBeUndefined();
    expect(body.fields.every((field) => typeof field._id === "string" && field._id)).toBe(true);
    // 마감 날짜만 주면 그날 23:59(서울)까지.
    expect(body.settings.closeAt).toBe("2026-12-18T14:59:00.000Z");
    expect(body.settings.openAt).toBeUndefined();
  });

  test("카드는 어디에, 무엇이, 비공개로 생기는지와 총점을 말한다", () => {
    const body = activityBody(quiz);
    const text = activityCardSummary({ boardName: "2학년 과학", spec: quiz, body });
    expect(text).toMatch(/「2학년 과학」 보드에 퀴즈 「광합성 확인 퀴즈」를 비공개로 만듭니다/);
    expect(text).toMatch(/문항 3개, 자동 채점 6점/);
    expect(text).toMatch(/마감/);
    expect(text.length).toBeLessThanOrEqual(300);
  });
});

describe("보드 고르기", () => {
  test("이름이 맞으면 그 보드, 없으면 지금 연 보드, 하나뿐이면 그 보드", () => {
    expect(pickBoard([science, homeroom], "2학년과학").board).toBe(science);
    expect(pickBoard([science, homeroom], "", homeroom._id).board).toBe(homeroom);
    expect(pickBoard([science], "").board).toBe(science);
    expect(pickBoard([science, homeroom], "").candidates).toHaveLength(2);
    expect(pickBoard([science, homeroom], "음악").missed).toBe(true);
    expect(pickBoard([], "과학").error).toMatch(/보드를 먼저 만들어야/);
  });

  test("「이 보드」는 지금 연 보드다(#1494: 보드 화면에서 다시 어느 보드인지 물음)", () => {
    const ask = "이 보드에 비공개 글 '점검'을 본문 '순서 확인'으로 작성해 줘";
    // 모델이 board 칸에 「이 보드」를 그대로 넣어도 연 보드.
    expect(pickBoard([science, homeroom], "이 보드", homeroom._id, { message: ask }).board).toBe(homeroom);
    expect(pickBoard([science, homeroom], "현재 보드에", homeroom._id).board).toBe(homeroom);
    // 사용자가 「이 보드」라 했는데 모델이 맞지 않는 이름을 넣으면 연 보드.
    expect(pickBoard([science, homeroom], "[시험] 보드 관리 검증", homeroom._id, { message: ask }).board).toBe(homeroom);
    // 사용자가 이 보드라 하지 않았거나, 연 보드가 없으면 예전대로 되묻는다.
    expect(pickBoard([science, homeroom], "음악", homeroom._id, { message: "음악 보드에 써 줘" }).missed).toBe(true);
    expect(pickBoard([science, homeroom], "음악", "", { message: ask }).missed).toBe(true);
    // 다른 보드 이름이 맞으면 그 보드(이 보드 글을 다른 보드로 옮기기).
    expect(pickBoard([science, homeroom], "2학년 과학", homeroom._id, { message: "이 보드 글을 2학년 과학으로 옮겨 줘" }).board).toBe(science);
  });

  test("이름 없이 \"○○ 수업 보드에\"라고 하면 연 보드가 아니라 그 수업 보드(햇살중: 기말고사 대비 보드를 연 채 지도안을 수업 보드에 올려 달라고 함)", () => {
    const course = { _id: "c".repeat(24), name: "2학년 과학", syllabus: "s1" };
    const exam = { _id: "e".repeat(24), name: "2학년 과학 기말고사 대비" };
    const boardless = { _id: "course:s2", name: "1학년 과학", course: "s2" };
    const ask = "다음 2학년 과학 수업 지도안 써서 수업 보드에 올려 줘. 지난 시간에 이어서";
    expect(pickBoard([course, exam], "", exam._id, { message: ask }).board).toBe(course);
    expect(pickBoard([course, exam, boardless], "", exam._id, { message: "1학년 과학 수업 보드에 퀴즈 만들어 줘" }).board).toBe(boardless);
    // "이 보드"·말한 이름이 있으면 그대로, 수업 보드라는 말이 없으면 연 보드.
    expect(pickBoard([course, exam], "", exam._id, { message: "2학년 과학 수업 지도안 이 보드에 올려 줘" }).board).toBe(exam);
    expect(pickBoard([course, exam], "", exam._id, { message: "2학년 과학 시험 범위 글 올려 줘" }).board).toBe(exam);
    // 모델이 연 보드 이름·id를 board에 넣어도 사용자가 짚은 수업 보드가 이긴다(#694 뒤 재측정).
    expect(pickBoard([course, exam], "2학년 과학 기말고사 대비", exam._id, { message: ask }).board).toBe(course);
    expect(pickBoard([course, exam], exam._id, exam._id, { message: ask }).board).toBe(course);
    // 사용자가 그 보드 이름까지 말했으면 그 보드.
    const both = "2학년 과학 수업 보드 말고 2학년 과학 기말고사 대비에 올려 줘";
    expect(pickBoard([course, exam], "2학년 과학 기말고사 대비", exam._id, { message: both }).board).toBe(exam);
    // 수업 이름이 말에 없으면 고르지 않는다.
    expect(pickBoard([course, exam], "", exam._id, { message: "수업 보드에 올려 줘" }).board).toBe(exam);
  });
});

describe("create_activity", () => {
  const ctx = (extra = {}) => ({
    academyId: "acad",
    user,
    school: { _id: "s1" },
    seasonId: "d".repeat(24),
    deps: { loadActivityTargets: async () => [science, homeroom], findEditableActivities: async () => [] },
    ...extra,
  });

  test("같은 보드에 이름이 같은 활동이 있으면 새로 만들지 않고 고치기로 돌린다(#845)", async () => {
    const made = { _id: "f".repeat(24), title: "흐름 신청", isDraft: true, fields: [{ type: "input" }, { type: "input" }, { type: "radio" }] };
    const row = { form: made, board: science, state: "비공개", pick: "2학년 과학/흐름 신청" };
    const deps = { loadActivityTargets: async () => [science, homeroom], findEditableActivities: async () => [row] };
    const spec = { title: "흐름 신청", kind: "application", questions: [{ label: "이름", type: "text" }, { label: "연락처", type: "text" }] };
    const plan = await createActivity.propose(ctx({ deps }), { ...spec, board: "2학년 과학" });
    expect(plan).toMatchObject({ error: "SAME_TITLE", redo: true, redoWith: "edit_activity" });
    expect(plan.summary).toContain("「2학년 과학」 보드에 이름이 같은 활동 「흐름 신청」(비공개, 문항 3개)이 이미 있어 새로 만들지 않았습니다");
    expect(plan.summary).toContain('edit_activity(activity "2학년 과학/흐름 신청")');
    // 다른 보드의 같은 이름이나 다른 이름은 그대로 만든다.
    const elsewhere = await createActivity.propose(ctx({ deps }), { ...spec, board: "3반 담임" });
    expectCardSaid(elsewhere, "create_activity");
    expect(elsewhere.error).toBeUndefined();
    const other = await createActivity.propose(ctx({ deps }), { ...spec, title: "흐름 신청 2차", board: "2학년 과학" });
    expect(other.error).toBeUndefined();
  });

  test("카드에는 고른 보드 id를 담아 누를 때 같은 보드에 만든다", async () => {
    const plan = await createActivity.propose(ctx(), { ...quiz, board: "2학년 과학" });
    expect(plan.error).toBeUndefined();
    expect(plan.input.board).toBe(science._id);
    expect(plan.summary).toMatch(/「2학년 과학」 보드/);
  });

  test("사용자가 따옴표로 준 이름을 모델이 잘라 내면 그 이름으로 되돌린다(#1194)", async () => {
    const message = "'[Muse 시험] 밤 점검 신청 양식'이라는 양식을 새로 만들어줘. 질문은 3개야";
    const spec = { title: "밤 점검 신청 양식", kind: "application", questions: [{ label: "이름", type: "text" }, { label: "희망 시간대", type: "radio", options: ["오전", "오후"] }], board: "2학년 과학" };
    const plan = await createActivity.propose(ctx({ userMessage: message }), spec);
    expect(plan.input.title).toBe("[Muse 시험] 밤 점검 신청 양식");
    expect(plan.summary).toContain("「[Muse 시험] 밤 점검 신청 양식」");
    // 따옴표 이름과 겹치지 않는 제목은 그대로 둔다.
    const other = await createActivity.propose(ctx({ userMessage: message }), { ...spec, title: "야간 점검 신청" });
    expect(other.input.title).toBe("야간 점검 신청");
  });

  test("보드가 여럿이고 말하지 않았으면 묻게 한다", async () => {
    const plan = await createActivity.propose(ctx(), quiz);
    expect(plan.error).toBe("NEEDS_BOARD");
    expect(plan.summary).toMatch(/「2학년 과학」, 「3반 담임」/);
    // 말로 물으라 돌려주지 않고 코드가 고르는 카드를 낸다(기준선 r7·r8 activity-parent-survey 고리 멈춤).
    expect(plan.ask.question).toBe("어느 보드에 만들까요?");
    expect(plan.ask.options.map((o) => o.label)).toEqual(expect.arrayContaining(["2학년 과학", "3반 담임"]));
    // 문항은 버리지 않는다: 보드를 묻는 답에 초안(문항·보기·정답)을 먼저 보인다(2026-12-18 luna 6단계 내용 통과 0/12).
    expect(plan.ask.lead).toMatch(/퀴즈 「광합성 확인 퀴즈」를 이렇게 준비했어요\(아직 저장하지 않았어요\)/);
    expect(plan.ask.lead).toMatch(/1\. \[객관식\] 광합성이 일어나는 곳은\? · 보기: 엽록체 \/ 미토콘드리아 \/ 핵 · 정답: 엽록체/);
    expect(plan.ask.lead).toMatch(/3\. \[단답\] 오늘 배운 점을 한 줄로/);
  });

  test("종류는 사용자 말이 정한다: 「퀴즈」라 했는데 kind를 비우면 퀴즈로 정해 정답을 요구한다(2026-12-19 activity-reading-quiz)", async () => {
    const message = "'어린 왕자' 독서 확인 퀴즈 활동 만들어 줘. 객관식 3문항, 서술형 1문항";
    const noKey = { title: "'어린 왕자' 독서 확인 퀴즈", questions: [{ label: "어린 왕자가 그려 달라고 한 것은?", type: "radio", options: ["양", "집"] }, { label: "느낀 점", type: "textarea" }] };
    const bare = await createActivity.propose(ctx({ userMessage: message }), { ...noKey, board: "2학년 과학" });
    expect(bare.error).toBe("INVALID_INPUT");
    expect(bare.summary).toMatch(/kind를 quiz\(퀴즈\)로 정했습니다.*정답이 없습니다/);
    // 모델이 general로 적어도 같다.
    expect((await createActivity.propose(ctx({ userMessage: message }), { ...noKey, kind: "general", board: "2학년 과학" })).error).toBe("INVALID_INPUT");
    const keyed = { ...noKey, questions: [{ ...noKey.questions[0], answer: "양" }, noKey.questions[1]] };
    const plan = await createActivity.propose(ctx({ userMessage: message }), { ...keyed, board: "2학년 과학" });
    expect(plan.input.kind).toBe("quiz");
    expect(plan.summary).toMatch(/퀴즈/);
  });

  test("말로 종류를 정하지 않는 때: 모델이 정한 종류, 고르는 문항 없는 퀴즈, 종류 이름이 둘", async () => {
    const survey = { title: "학부모 만족도 설문", questions: [{ label: "만족하시나요?", type: "rating" }] };
    const said = await createActivity.propose(ctx({ userMessage: "학부모 만족도 설문 활동 만들어 줘" }), { ...survey, board: "2학년 과학" });
    expect(said.input.kind).toBe("survey");
    const essay = { title: "독서 퀴즈", questions: [{ label: "줄거리를 쓰세요", type: "textarea" }] };
    expect((await createActivity.propose(ctx({ userMessage: "독서 퀴즈 만들어 줘" }), { ...essay, board: "2학년 과학" })).input.kind).toBeUndefined();
    expect((await createActivity.propose(ctx({ userMessage: "퀴즈랑 설문 만들어 줘" }), { ...survey, title: "묶음", board: "2학년 과학" })).input.kind).toBeUndefined();
    expect((await createActivity.propose(ctx({ userMessage: "독서 퀴즈 만들어 줘" }), { ...essay, kind: "assessment", board: "2학년 과학" })).input.kind).toBe("assessment");
  });

  test("명세 오류는 저장 전에 모델에게 돌려보낸다", async () => {
    const plan = await createActivity.propose(ctx(), { ...quiz, board: "2학년 과학", questions: [{ ...quiz.questions[0], answer: "핵막" }] });
    expect(plan).toMatchObject({ error: "INVALID_INPUT", redo: true });
  });

  test("누르면 화면의 활동 만들기 API를 같은 사용자로 부르고 편집 화면 링크를 준다", async () => {
    const calls = [];
    const createForm = async (req, res) => {
      calls.push(req);
      res.status(200).send({ form: { _id: "f".repeat(24) } });
    };
    const done = await createActivity.commit(ctx({ deps: { loadActivityTargets: async () => [science], createForm } }), {
      ...quiz,
      board: science._id,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].user).toBe(user);
    expect(calls[0].body).toMatchObject({ board: science._id, title: "광합성 확인 퀴즈", isDraft: true });
    expect(done.summary).toMatch(/비공개로 만들었습니다\(문항 3개\)/);
    expect(done.links[0].path).toBe(editPath(science._id, "f".repeat(24)));
  });

  test("사용자가 공개해 달라고 했으면 카드에 공개를 적고 같은 저장으로 공개한다, 같은 활동을 다시 부르면 앞 항목을 바꾼다(#1485)", async () => {
    const message = "활동 두 개를 만들어 줘. 1) 단답형 '39R 단답' 2) 객관식 '39R 객관식'. 두 활동 모두 응답받을 수 있게 공개해 줘.";
    const short = { title: "39R 단답", kind: "survey", questions: [{ label: "오늘 점심에 먹은 음식은?", type: "text" }], board: "2학년 과학" };
    const plan = await createActivity.propose(ctx({ userMessage: message }), short);
    expect(plan.input.publish).toBe(true);
    expect(plan.summary).toContain("만들고 바로 공개합니다");
    // 같은 보드의 같은 이름 새 활동은 같은 target이라 카드에서 앞 항목을 바꾼다(writeConfirm #788).
    const again = await createActivity.propose(ctx({ userMessage: message }), { ...short, title: "39R  단답" });
    expect(again.target).toBe(plan.target);
    const other = await createActivity.propose(ctx({ userMessage: message }), { ...short, title: "39R 객관식" });
    expect(other.target).not.toBe(plan.target);
    // 참/거짓이 아닌 공개 칸은 없는 것으로 본다(tc-card-fix). 공개 여부는 사용자 말이 정한다.
    for (const publish of ["비공개", "", 0]) expect(createActivity.input.safeParse({ ...short, publish }).data?.publish).toBeUndefined();
    expect(createActivity.input.safeParse({ ...short, publish: "비공개" }).success).toBe(true);
    // 공개를 말하지 않았거나 비공개라고 했으면 모델이 publish를 넣어도 비공개(사용자 말이 정한다).
    expect((await createActivity.propose(ctx({ userMessage: "'39R 단답' 만들어 줘" }), { ...short, publish: true })).input.publish).toBeUndefined();
    expect((await createActivity.propose(ctx({ userMessage: "'39R 단답'을 비공개로 만들어 줘" }), { ...short, publish: true })).input.publish).toBeUndefined();
    const calls = [];
    const createForm = async (req, res) => {
      calls.push(req);
      res.status(200).send({ form: { _id: "f".repeat(24) } });
    };
    const done = await createActivity.commit(ctx({ deps: { loadActivityTargets: async () => [science], createForm } }), plan.input);
    expect(calls[0].body.isDraft).toBe(false);
    expect(done.summary).toContain("만들고 공개했습니다");
    expect(done.expect.isDraft).toBe(false);
  });

  test("보드가 없는 내 수업이면 수업 보드를 먼저 만들고 그 보드에 활동을 만든다", async () => {
    const course = { _id: "course:" + "c".repeat(24), name: "2학년 과학", course: "c".repeat(24), students: 23 };
    const plan = await createActivity.propose(ctx({ deps: { loadActivityTargets: async () => [course] } }), {
      ...quiz,
      board: "2학년 과학",
    });
    expect(plan.summary).toMatch(/수업 보드가 아직 없어 먼저 만듭니다\(수업 담당 교사는 관리자, 수강생 23명은 응답자\)/);
    expect(plan.input.board).toBe(course._id);
    const order = [];
    const createCourseBoard = async (req, res) => {
      order.push(["board", req.params._id]);
      res.status(200).send({ board: { _id: "b".repeat(24) } });
    };
    const createForm = async (req, res) => {
      order.push(["form", req.body.board]);
      res.status(200).send({ form: { _id: "f".repeat(24) } });
    };
    const done = await createActivity.commit(
      ctx({ deps: { loadActivityTargets: async () => [course], createCourseBoard, createForm } }),
      { ...quiz, board: course._id }
    );
    expect(order).toEqual([["board", "c".repeat(24)], ["form", "b".repeat(24)]]);
    expect(done.summary).toMatch(/수업 보드를 만들고/);
    expect(done.links[0].path).toBe(editPath("b".repeat(24), "f".repeat(24)));
  });

  test("만들 곳이 하나도 없으면 권한 탓이 아니라 보드가 없다고 알린다", async () => {
    const plan = await createActivity.propose(ctx({ deps: { loadActivityTargets: async () => [] } }), quiz);
    expect(plan.error).toBe("NO_BOARD");
    expect(plan.summary).toMatch(/보드를 먼저 만들어야/);
  });

  test("누를 때 권한이 없어졌으면 저장하지 않는다", async () => {
    await expect(
      createActivity.commit(ctx({ deps: { loadActivityTargets: async () => [homeroom] } }), { ...quiz, board: science._id })
    ).rejects.toThrow(/권한이 없어졌거나/);
  });
});

describe("컨트롤러 호출", () => {
  test("403과 상수 문구는 한국어로 바꾸고, 400의 한국어 문구는 그대로", async () => {
    const forbid = async (req, res) => res.status(403).send({ message: "PERMISSION_DENIED" });
    await expect(callController(forbid, { user, forbidden: "보드 관리자만 할 수 있습니다." })).rejects.toThrow("보드 관리자만 할 수 있습니다.");
    const missing = async (req, res) => res.status(404).send({ message: "BOARD_NOT_FOUND" });
    await expect(callController(missing, { user })).rejects.toThrow(/찾지 못했습니다/);
    const invalid = async (req, res) => res.status(400).send({ message: "퀴즈와 평가 모드는 함께 켤 수 없습니다." });
    await expect(callController(invalid, { user })).rejects.toThrow("퀴즈와 평가 모드는 함께 켤 수 없습니다.");
    const ok = async (req, res) => res.status(200).send({ form: { _id: "x" } });
    await expect(callController(ok, { user, body: { a: 1 } })).resolves.toEqual({ form: { _id: "x" } });
  });
});

test("누르지 않은 카드를 고칠 때는 그 카드의 보드를 이어받고 다시 묻지 않는다(#2847 20묶음)", async () => {
  const card = { id: "card1", items: [{ toolName: "create_activity", input: { ...quiz, board: homeroom._id } }] };
  const at = (input, pageContext) =>
    createActivity.propose({ user, message: "4번 문항만 고쳐 줘", userMessage: "4번 문항만 고쳐 줘", heard: "퀴즈 만들어 줘", pageContext, deps: { loadActivityTargets: async () => [science, homeroom], findEditableActivities: async () => [] } }, { ...quiz, ...input });
  for (const board of [undefined, homeroom.name, homeroom._id]) {
    expect((await at({ board }, { openCard: card })).input?.board).toBe(homeroom._id);
    expect((await at({ board }, {})).error).toBe("NEEDS_BOARD");
  }
});
