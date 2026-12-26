import saveStudentRecords, { SCREEN_PICK } from "../defs/saveStudentRecords.tool.js";
import { archivePath } from "../lib/archiveTarget.js";
import { archiveDraftToInput, saveArchiveDraft } from "../lib/archiveDraftSave.js";
import { archiveDraftRows, pickArchiveDraftTarget, resolveArchiveDraftContext } from "../lib/archiveDraftTarget.js";
import {
  archiveEditScope,
  archivePinOf,
  archiveSaveCard,
  matchArchiveItem,
  nextArchiveData,
  planArchiveSave,
  writableArchiveFields,
} from "../lib/archiveWrite.js";

const career = {
  label: "진로 희망",
  dataType: "object",
  fields: [
    { label: "희망 직업", type: "input" },
    { label: "희망 계열", type: "select", options: ["인문", "자연", "예체능"] },
    { label: "집 주소", type: "input" },
    { label: "증빙", type: "file" },
  ],
  authTeacher: "viewAndEditMyStudents",
  authStudent: "view",
};
const counsel = {
  label: "상담기록",
  dataType: "array",
  fields: [
    { label: "날짜", type: "input" },
    { label: "내용", type: "input" },
  ],
  authTeacher: "viewAndEditStudents",
};
const managerOnly = { label: "학적 메모", dataType: "object", fields: [{ label: "메모" }], authManager: "viewAndEdit" };

const reg = (id, name, teacher = "t1", userId = `s${id}`) => ({
  _id: `r${id}`.padEnd(24, "0"),
  user: `u${id}`.padEnd(24, "0"),
  userId,
  userName: name,
  grade: "2",
  teacher,
});
const regs = [reg("1", "김하늘"), reg("2", "이바다"), reg("3", "박구름", "t9"), reg("4", "최별", "t1"), reg("5", "최별", "t9", "s5x")];
const asRow = (one, data) => ({ _id: one._id, user: one.user, studentId: one.userId, studentName: one.userName, data });

describe("학생 기록 칸 값 정하기(lib/archiveWrite)", () => {
  test("권한 범위는 학생 기록 화면의 저장 규칙과 같다", () => {
    expect(archiveEditScope(career, { teacher: true })).toBe("mine");
    expect(archiveEditScope(counsel, { teacher: true })).toBe("all");
    expect(archiveEditScope(managerOnly, { teacher: true })).toBe("");
    expect(archiveEditScope(managerOnly, { manager: true })).toBe("all");
    expect(archiveEditScope(career, { manager: true })).toBe("");
  });

  test("파일·개인정보 칸은 쓰지 않고, 항목은 이름 일부로 찾는다", () => {
    expect(writableArchiveFields(career).map((field) => field.label)).toEqual(["희망 직업", "희망 계열"]);
    expect(matchArchiveItem([career, counsel], "진로").item.label).toBe("진로 희망");
    expect(matchArchiveItem([career, counsel], "상담 기록").item.label).toBe("상담기록");
    expect(matchArchiveItem([career, counsel], "봉사").none).toBe(true);
  });

  test("한 줄 기록: 선택지 검사, 덮어쓰기는 overwrite일 때만, 막힌 칸·동명이인·범위 밖 학생은 이유와 함께", () => {
    const rows = [asRow(regs[0], { "희망 직업": "" }), asRow(regs[1], { "희망 직업": "교사" }), asRow(regs[3], {}), asRow(regs[4], {})];
    const plan = planArchiveSave({
      item: career,
      rows,
      entries: [
        { student: "김하늘", field: "희망 직업", value: "수의사" },
        { student: "김하늘", field: "계열", value: "자연" },
        { student: "이바다", field: "희망 직업", value: "의사" },
        { student: "김하늘", field: "집 주소", value: "행복로" },
        { student: "최별", field: "희망 직업", value: "작가" },
        { student: "박구름", field: "희망 직업", value: "요리사" },
        { student: "김하늘", field: "희망 계열", value: "공학" },
        { student: "한솔", field: "희망 직업", value: "가수" },
        { student: "김하늘", field: "특기", value: "수영" },
      ],
      others: [asRow(regs[2], undefined)],
    });
    expect(plan.append).toBe(false);
    expect(plan.changes).toEqual([
      { registration: regs[0]._id, studentName: "김하늘", label: "희망 직업", value: "수의사", before: "" },
      { registration: regs[0]._id, studentName: "김하늘", label: "희망 계열", value: "자연", before: "" },
    ]);
    expect(plan.kept).toEqual([{ studentName: "이바다", label: "희망 직업" }]);
    expect(plan.problems).toEqual([
      "집 주소: 파일·개인정보 칸이라 Alter가 쓰지 않습니다(권한 문제 아님, 화면에서 직접 입력)",
      "최별: 같은 이름의 학생이 2명이라 학생 아이디로 골라야 합니다",
      "박구름: 이 기록을 고칠 수 있는 내 범위 밖의 학생입니다",
      "김하늘 희망 계열: 선택지(인문·자연·예체능)에 없는 값",
      "한솔: 이번 학기 이 학교 학생 중 맞는 학생이 없습니다",
      "특기: 「진로 희망」 기록에 없는 칸입니다. 이 기록에 있는 칸은 「희망 직업」, 「희망 계열」입니다",
    ]);
    // 까닭마다 코드가 다르다(#1149): 칸 이름이 틀린 것·범위 밖 학생을 같은 "권한 없음"으로 뭉치지 않는다.
    expect(plan.issues.map((one) => one.code)).toEqual([
      "FIELD_NOT_WRITABLE",
      "AMBIGUOUS_STUDENT",
      "STUDENT_OUT_OF_SCOPE",
      "VALUE_INVALID",
      "NO_SUCH_STUDENT",
      "NO_SUCH_FIELD",
    ]);
    const again = planArchiveSave({ item: career, rows, entries: [{ student: "이바다", field: "희망 직업", value: "의사" }], overwrite: true });
    expect(again.changes[0]).toMatchObject({ value: "의사", before: "교사" });
  });

  test("초안 행처럼 사용자 _id로 적은 학생도 찾는다", () => {
    const plan = planArchiveSave({ item: career, rows: [asRow(regs[0], {})], entries: [{ student: regs[0].user, field: "희망 직업", value: "수의사" }] });
    expect(plan.changes).toHaveLength(1);
  });

  test("여러 칸 기록 카드는 학생마다 칸별 값을 보인다(#1209)", () => {
    const service = { label: "봉사활동실적", dataType: "array", fields: [{ label: "활동명" }, { label: "시간", type: "input-number" }, { label: "구분", type: "select", options: ["교내", "교외"] }], authTeacher: "viewAndEditStudents" };
    const rows = [asRow(regs[0], [])];
    const plan = planArchiveSave({
      item: service,
      rows,
      entries: [
        { student: "김하늘", field: "활동명", value: "교내 환경정화" },
        { student: "김하늘", field: "시간", value: "2" },
        { student: "김하늘", field: "구분", value: "교내" },
      ],
    });
    expect(archiveSaveCard(plan)).toEqual({ fields: [{ label: "김하늘", value: "활동명 교내 환경정화 · 시간 2 · 구분 교내" }], note: "학생마다 새 줄 하나" });
    // 선택지에 없는 값이 하나라도 있으면 그 학생 줄은 빈칸을 남긴 채 덧붙이지 않는다.
    const bad = planArchiveSave({
      item: service,
      rows,
      entries: [
        { student: "김하늘", field: "활동명", value: "해외 봉사" },
        { student: "김하늘", field: "구분", value: "해외" },
      ],
    });
    expect(bad.changes).toEqual([]);
    expect(bad.issues.map((one) => one.code)).toEqual(["VALUE_INVALID", "ROW_INCOMPLETE"]);
  });

  test("한 줄 기록 카드는 바꾸는 칸의 전 값도 보인다", () => {
    const plan = planArchiveSave({ item: career, rows: [asRow(regs[0], { "희망 직업": "교사" })], entries: [{ student: "김하늘", field: "희망 직업", value: "수의사" }], overwrite: true });
    expect(archiveSaveCard(plan).fields).toEqual([{ label: "김하늘", value: "수의사", before: "교사" }]);
  });

  test("여러 줄 기록은 학생마다 한 줄을 덧붙이고, 핀은 지금 줄 수로 정한다", () => {
    const rows = [asRow(regs[0], [{ 날짜: "2026-11-02", 내용: "진로 상담" }])];
    const plan = planArchiveSave({
      item: counsel,
      rows,
      entries: [
        { student: "김하늘", field: "날짜", value: "2026-12-12" },
        { student: "김하늘", field: "내용", value: "학습 습관 상담" },
      ],
    });
    expect(plan.append).toBe(true);
    expect(plan.changes.map((one) => one.before)).toEqual(["#1", "#1"]);
    expect(nextArchiveData(counsel, rows[0].data, { 날짜: "2026-12-12", 내용: "학습 습관 상담" })).toEqual([
      { 날짜: "2026-11-02", 내용: "진로 상담" },
      { 날짜: "2026-12-12", 내용: "학습 습관 상담" },
    ]);
    expect(nextArchiveData(career, { "희망 직업": "교사", "집 주소": "행복로" }, { "희망 직업": "의사" })).toEqual({
      "희망 직업": "의사",
      "집 주소": "행복로",
    });
  });

  test("여러 줄 기록의 「고쳐 줘」는 있는 줄을 고친다: 줄 번호, 또는 덮어쓰기에 줄이 하나면 그 줄(#1484)", () => {
    const rows = [asRow(regs[0], [{ 날짜: "12-16", 내용: "수업에 적극적으로 참여함" }]), asRow(regs[1], [{ 날짜: "12-01", 내용: "가" }, { 날짜: "12-02", 내용: "나" }])];
    const one = planArchiveSave({ item: counsel, rows, entries: [{ student: "김하늘", field: "내용", value: "발표도 잘함" }], overwrite: true });
    expect(one.changes).toEqual([{ registration: regs[0]._id, studentName: "김하늘", label: "내용", value: "발표도 잘함", before: "수업에 적극적으로 참여함", row: 1 }]);
    expect(archiveSaveCard(one)).toEqual({ fields: [{ label: "김하늘 1번째 줄", value: "발표도 잘함", before: "수업에 적극적으로 참여함", i18n: { label: { key: "say.label.studentRow", params: { name: "김하늘", n: 1 } } } }], note: "번호 적힌 줄은 있는 줄을 고침" });
    expect(nextArchiveData(counsel, rows[0].data, { 내용: "발표도 잘함" }, 1)).toEqual([{ 날짜: "12-16", 내용: "발표도 잘함" }]);
    // 줄이 여럿이면 고르지 않고 되묻는다. 번호를 주면 그 줄만.
    const many = planArchiveSave({ item: counsel, rows, entries: [{ student: "이바다", field: "내용", value: "다" }], overwrite: true });
    expect(many.changes).toEqual([]);
    expect(many.issues[0].code).toBe("AMBIGUOUS_ROW");
    const second = planArchiveSave({ item: counsel, rows, entries: [{ student: "이바다", field: "내용", value: "다", row: 2 }] });
    expect(second.changes[0]).toMatchObject({ row: 2, before: "나", value: "다" });
    expect(nextArchiveData(counsel, rows[1].data, { 내용: "다" }, 2)).toEqual([{ 날짜: "12-01", 내용: "가" }, { 날짜: "12-02", 내용: "다" }]);
    expect(planArchiveSave({ item: counsel, rows, entries: [{ student: "이바다", field: "내용", value: "다", row: 3 }] }).issues[0].code).toBe("NO_SUCH_ROW");
    // 덮어쓰라는 말이 없으면 예전처럼 새 줄을 덧붙인다.
    expect(planArchiveSave({ item: counsel, rows, entries: [{ student: "김하늘", field: "내용", value: "새 관찰" }] }).changes[0]).toMatchObject({ before: "#1" });
  });

  test("저장 링크는 저장한 학생을 화면 「학생 선택」에 더해 연다(#1484)", () => {
    const id = "6".repeat(24);
    expect(archivePath("관찰 메모", [id, "bad id"])).toBe(`/archive/${encodeURIComponent("관찰 메모")}?students=${id}`);
    expect(archivePath("관찰 메모")).toBe(`/archive/${encodeURIComponent("관찰 메모")}`);
  });
});

const ctx = (extra = {}) => ({
  academyId: "eval",
  user: { _id: "t1", academyId: "eval" },
  school: { _id: "school1" },
  seasonId: "season1",
  ...extra,
  deps: {
    loadArchiveTarget: async () => ({ items: [{ item: career, scope: "mine" }, { item: counsel, scope: "all" }], regs }),
    loadArchiveData: async (list, label) =>
      new Map(list.map((one) => [one._id, label === "상담기록" ? [{ 날짜: "2026-11-02", 내용: "진로 상담" }] : one.userName === "이바다" ? { "희망 직업": "교사" } : {}])),
    ...(extra.deps || {}),
  },
});

describe("save_student_records: 확인 카드를 누르면 학생 기록 화면과 같은 API로 저장", () => {
  test("카드 글과 등록 id로 고정한 입력, 지금 값 핀을 만든다", async () => {
    const plan = await saveStudentRecords.propose(ctx(), { item: "진로", entries: [{ student: "김하늘", field: "희망 직업", value: "수의사" }] });
    expect(plan.summary).toBe("학생 기록 「진로 희망」 희망 직업 칸에 1명 저장: 김하늘 수의사. 「진로 희망」은 학생도 보는 기록입니다.");
    expect(plan.input).toEqual({ item: "진로 희망", entries: [{ student: regs[0]._id, field: "희망 직업", value: "수의사" }], overwrite: true });
    expect(plan.pin).toBe(archivePinOf([{ registration: regs[0]._id, label: "희망 직업", before: "" }]));
  });

  test("내 반이 아닌 학생, 고칠 수 없는 항목은 이유를 돌려준다", async () => {
    const outside = await saveStudentRecords.propose(ctx(), { item: "진로 희망", entries: [{ student: "박구름", field: "희망 직업", value: "요리사" }] });
    expect(outside.error).toBe("STUDENT_OUT_OF_SCOPE");
    expect(outside.summary).toMatch(/박구름: 이 기록을 고칠 수 있는 내 범위 밖의 학생입니다\. 이 항목은 내가 담임·부담임인 학생만/);
    const typo = await saveStudentRecords.propose(ctx(), { item: "진로 희망", entries: [{ student: "김하늘", field: "특기", value: "수영" }] });
    expect(typo.error).toBe("NO_SUCH_FIELD");
    expect(typo.summary).not.toMatch(/권한/);
    expect(typo.summary).toMatch(/이 기록에 있는 칸은 「희망 직업」, 「희망 계열」입니다/);
    const unknown = await saveStudentRecords.propose(ctx(), { item: "학적 메모", entries: [{ student: "김하늘", field: "메모", value: "x" }] });
    expect(unknown.summary).toMatch(/고칠 수 있는 항목: 진로 희망, 상담기록/);
    const asked = { item: "진로", entries: [{ student: "김하늘", field: "희망 직업", value: "x" }] };
    // 양식에 항목은 있는데 내 길이 하나도 없으면 권한 문제다.
    const none = await saveStudentRecords.propose(ctx({ deps: { loadArchiveTarget: async () => ({ items: [], allItems: [{ label: "학적 메모" }], regs }) } }), asked);
    expect(none.error).toBe("NO_PERMISSION_PATH");
    expect(none.summary).toMatch(/고칠 수 있는 학생 기록 항목이 없습니다/);
    // 양식에 항목이 하나도 없으면 권한 탓으로 말하지 않는다(#1149 재검증).
    const empty = await saveStudentRecords.propose(ctx({ deps: { loadArchiveTarget: async () => ({ items: [], allItems: [], regs }) } }), asked);
    expect(empty.error).toBe("NO_SUCH_ITEM");
    expect(empty.summary).toMatch(/항목이 하나도 없습니다\. 권한 문제가 아니라/);
  });

  test("학교 관리자가 권한이 꺼진 항목에 저장하려 하면 권한 여는 카드로 이어 간다(#1149 24라운드)", async () => {
    const closed = { label: "24R 양식", dataType: "object", fields: [{ label: "소감", type: "input" }], authManager: "undefined", authTeacher: "undefined" };
    const target = (manager) => async () => ({ items: [], allItems: [closed], regs, manager });
    const asked = { item: "24R 양식", entries: [{ student: "김하늘", field: "소감", value: "좋았다" }] };
    const offered = await saveStudentRecords.propose(ctx({ deps: { loadArchiveTarget: target(true) } }), asked);
    expect(offered.error).toBe("NO_PERMISSION_PATH");
    expect(offered.offer).toEqual(expect.objectContaining({ tool: "manage_record_form" }));
    expect(offered.offer.text).toContain("「24R 양식」");
    const teacher = await saveStudentRecords.propose(ctx({ deps: { loadArchiveTarget: target(false) } }), asked);
    expect(teacher.error).toBe("NO_PERMISSION_PATH");
    expect(teacher.offer).toBeUndefined();
  });

  test("누르면 학생 기록을 열고(없으면 화면처럼 만든다) 바꾼 칸만 얹어 같은 사용자로 저장한다", async () => {
    const calls = [];
    const archiveControllers = {
      findByRegistration: async (req, res) => {
        calls.push({ step: "open", query: req.query, user: req.user._id });
        res.status(200).send({ archive: { _id: "a1".padEnd(24, "0"), data: { "진로 희망": { "집 주소": "행복로" } } } });
      },
      updateByRegistration: async (req, res) => {
        calls.push({ step: "save", id: req.params._id, body: req.body });
        res.status(200).send({});
      },
    };
    const run = ctx({ deps: { archiveControllers } });
    const plan = await saveStudentRecords.propose(run, {
      item: "진로 희망",
      entries: [
        { student: "김하늘", field: "희망 직업", value: "수의사" },
        { student: "김하늘", field: "희망 계열", value: "자연" },
      ],
    });
    const done = await saveStudentRecords.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([
      { step: "open", query: { registration: regs[0]._id, label: "진로 희망" }, user: "t1" },
      {
        step: "save",
        id: "a1".padEnd(24, "0"),
        body: {
          registration: regs[0]._id,
          label: "진로 희망",
          changes: { edited: [{ base: expect.any(Object), values: { "희망 직업": "수의사", "희망 계열": "자연" } }], added: [], removed: [] },
          via: "alter",
        },
      },
    ]);
    // 기록 화면은 「학생 선택」에서 고른 학생만 보여(#1484), 링크가 저장한 학생을 골라 연다.
    expect(done.summary).toBe(`학생 기록 「진로 희망」 희망 직업·희망 계열 칸에 1명 저장했습니다. ${SCREEN_PICK}`);
    expect(done.links[0].path).toBe(archivePath("진로 희망", [regs[0]._id]));
    expect(done.refresh).toBe("archives");
  });

  test("여러 줄 기록은 한 줄을 덧붙이고, 카드를 만든 뒤 줄이 늘었으면 저장하지 않는다", async () => {
    const plan = await saveStudentRecords.propose(ctx(), {
      item: "상담",
      entries: [
        { student: "박구름", field: "날짜", value: "2026-12-12" },
        { student: "박구름", field: "내용", value: "학습 습관 상담" },
      ],
    });
    expect(plan.summary).toMatch(/^학생 기록 「상담기록」에 1명 한 줄씩 덧붙임\(날짜·내용\): 박구름\./);
    const later = ctx({
      deps: {
        loadArchiveData: async (list) => new Map(list.map((one) => [one._id, [{ 날짜: "1" }, { 날짜: "2" }]])),
        archiveControllers: { findByRegistration: async () => { throw new Error("불리면 안 됨"); } },
      },
    });
    await expect(saveStudentRecords.commit(later, plan.input, { pin: plan.pin })).rejects.toMatchObject({ status: 409 });
  });

  test("여러 줄 기록의 있는 줄 고치기는 그 줄만 바꿔 저장하고 「고쳤습니다(새 줄 아님)」로 답한다(#1484)", async () => {
    const saved = [];
    const archiveControllers = {
      findByRegistration: async (req, res) => res.status(200).send({ archive: { _id: "a1".padEnd(24, "0"), data: { 상담기록: [{ 날짜: "2026-11-02", 내용: "진로 상담" }] } } }),
      updateByRegistration: async (req, res) => {
        saved.push(req.body.changes);
        res.status(200).send({});
      },
    };
    const run = ctx({ deps: { archiveControllers } });
    const plan = await saveStudentRecords.propose(run, { item: "상담", entries: [{ student: "박구름", field: "내용", value: "진로 상담(보완)" }], overwrite: true });
    expect(plan.summary).toMatch(/^학생 기록 「상담기록」의 있는 줄을 고침\(새 줄 아님\): 박구름 1번째 줄\./);
    expect(plan.input.entries).toEqual([{ student: regs[2]._id, field: "내용", value: "진로 상담(보완)", row: 1 }]);
    const done = await saveStudentRecords.commit(run, plan.input, { pin: plan.pin });
    expect(saved).toEqual([
      {
        edited: [{ rowId: expect.any(String), base: { 날짜: "2026-11-02", 내용: "진로 상담" }, values: { 내용: "진로 상담(보완)" } }],
        added: [],
        removed: [],
      },
    ]);
    expect(done.summary).toMatch(/^학생 기록 「상담기록」의 있는 줄 1개를 고쳤습니다\(새 줄 아님\): 박구름 1번째 줄\./);
    expect(done.summary).not.toContain("덧붙였습니다");
  });

  test("누른 사이 다른 사람이 같은 칸을 고쳤으면 덮지 않고 카드가 낡았다고 알린다", async () => {
    const archiveControllers = {
      findByRegistration: async (req, res) => res.status(200).send({ archive: { _id: "a1".padEnd(24, "0"), data: {} } }),
      updateByRegistration: async (req, res) => res.status(409).send({ message: "ARCHIVE_CONFLICT", conflicts: [{ kind: "cell", field: "희망 직업", theirs: "교사" }] }),
    };
    const run = ctx({ deps: { archiveControllers } });
    const plan = await saveStudentRecords.propose(run, { item: "진로 희망", entries: [{ student: "김하늘", field: "희망 직업", value: "수의사" }] });
    await expect(saveStudentRecords.commit(run, plan.input, { pin: plan.pin })).rejects.toMatchObject({
      code: "CHANGED_SINCE_CARD",
      message: "카드를 만든 뒤 다른 사람이 같은 칸을 고쳤습니다. 지금 값을 다시 보고 요청해 주세요.",
    });
  });

  test("저장 뒤 다시 읽기(#879): 한 줄 기록은 칸 값, 여러 줄 기록은 늘어난 줄을 본다", async () => {
    const archiveControllers = {
      findByRegistration: async (req, res) => res.status(200).send({ archive: { _id: "a1".padEnd(24, "0"), data: {} } }),
      updateByRegistration: async (req, res) => res.status(200).send({}),
    };
    const run = ctx({ deps: { archiveControllers } });
    const one = await saveStudentRecords.propose(run, { item: "진로 희망", entries: [{ student: "김하늘", field: "희망 직업", value: "수의사" }] });
    const saved = await saveStudentRecords.commit(run, one.input, { pin: one.pin });
    expect(await saveStudentRecords.verify(run, one.input, saved)).toEqual({ ok: false, note: "학생 기록 1명이 저장한 값과 다릅니다." });
    const read = ctx({ deps: { loadArchiveData: async (list) => new Map(list.map((reg) => [reg._id, { "희망 직업": "수의사" }])) } });
    expect(await saveStudentRecords.verify(read, one.input, saved)).toEqual({ ok: true });

    const many = await saveStudentRecords.propose(run, { item: "상담", entries: [{ student: "박구름", field: "내용", value: "학습 습관 상담" }] });
    const added = await saveStudentRecords.commit(run, many.input, { pin: many.pin });
    expect(await saveStudentRecords.verify(run, many.input, added)).toEqual({ ok: false, note: "학생 기록 1명이 저장한 값과 다릅니다." });
    const grown = ctx({ deps: { loadArchiveData: async (list) => new Map(list.map((reg) => [reg._id, [{}, {}]])) } });
    expect(await saveStudentRecords.verify(grown, many.input, added)).toEqual({ ok: true });
  });
  test("누를 때 카드의 칸이 개인정보·파일 칸이거나 양식에 없으면 열지도 않고 막는다", async () => {
    const run = ctx({ deps: { archiveControllers: { findByRegistration: async () => { throw new Error("불리면 안 됨"); } } } });
    await expect(
      saveStudentRecords.commit(run, { item: "진로 희망", entries: [{ student: regs[0]._id, field: "집 주소", value: "x" }], overwrite: true }, {})
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("학생 기록 초안: 화면 밖 문맥과 저장 카드", () => {
  const items = [{ item: career, scope: "mine" }, { item: counsel, scope: "all" }];

  test("한 줄 기록만 초안 대상이고, 학생은 말한 이름이 먼저, 없으면 내 반", () => {
    const named = pickArchiveDraftTarget({ items, regs, userId: "t1", text: "김하늘 진로 희망 초안 써 줘" });
    expect(named.item.label).toBe("진로 희망");
    expect(named.students.map((one) => one.userName)).toEqual(["김하늘"]);
    const homeroom = pickArchiveDraftTarget({ items, regs, userId: "t1", text: "우리 반 기록 초안 써 줘" });
    expect(homeroom.item.label).toBe("진로 희망");
    expect(homeroom.students.map((one) => one.userName)).toEqual(["김하늘", "이바다", "최별"]);
    const outside = pickArchiveDraftTarget({ items, regs, userId: "t1", text: "박구름 진로 희망 초안" });
    expect(outside.stop).toMatch(/내가 고칠 수 있는 학생이 아닙니다/);
    const onlyArray = pickArchiveDraftTarget({ items: [{ item: counsel, scope: "all" }], regs, userId: "t1", text: "상담 기록 초안" });
    expect(onlyArray.stop).toMatch(/한 줄 학생 기록 항목이 없어/);
  });

  test("실행기가 읽는 행은 화면과 같은 꼴(학생은 사용자 _id, 값은 지금 칸)", () => {
    const rows = archiveDraftRows(career, [regs[0]], new Map([[regs[0].user, { "희망 직업": "교사" }]]));
    expect(rows).toEqual([
      {
        studentId: regs[0].user,
        studentName: "김하늘",
        studentGrade: "2",
        registrationId: regs[0]._id,
        values: { "희망 직업": "교사", "희망 계열": "" },
      },
    ]);
  });

  test("학생 기록 화면이 행을 넘겼으면 그대로, 아니면 서버가 문맥을 만들고 고른 것을 알린다", async () => {
    const screen = { pageType: "archive", archiveLabel: "진로 희망", rows: [] };
    expect(await resolveArchiveDraftContext({ ctx: { pageContext: screen } }, async () => { throw new Error("불리면 안 됨"); })).toBeNull();
    const found = await resolveArchiveDraftContext({ ctx: { message: "우리 반 진로 희망 초안" } }, async ({ text }) => {
      expect(text).toBe("우리 반 진로 희망 초안");
      return { pageContext: { pageType: "archive", archiveLabel: "진로 희망", rows: [{}, {}] } };
    });
    expect(found.ctx.pageContext.archiveLabel).toBe("진로 희망");
    expect(found.note).toBe(" 학생 기록은 「진로 희망」으로, 학생은 2명으로 골랐습니다.");
    const stop = await resolveArchiveDraftContext({ ctx: { message: "기록 초안" } }, async () => ({ summary: "어느 항목인지 물어보세요." }));
    expect(stop.stop).toBe("어느 항목인지 물어보세요.");
  });

  test("초안 행을 저장 입력으로 바꾸고 저장 카드를 낸다", async () => {
    const draft = {
      kind: "archive",
      fillEmptyOnly: true,
      rows: [
        { studentId: regs[0].user, studentName: "김하늘", values: { "희망 직업": "수의사를 꿈꾸며 동물 관련 탐구를 이어 감." } },
        { studentId: regs[1].user, studentName: "이바다", values: { "희망 직업": " " } },
      ],
    };
    expect(archiveDraftToInput(draft, "진로 희망")).toEqual({
      item: "진로 희망",
      entries: [{ student: regs[0].user, field: "희망 직업", value: "수의사를 꿈꾸며 동물 관련 탐구를 이어 감." }],
    });
    const card = { id: "c1" };
    const ok = await saveArchiveDraft({ ctx: { pageContext: { archiveLabel: "진로 희망" } }, draft }, async (tool, _ctx, input) => {
      expect(tool.name).toBe("save_student_records");
      expect(input.entries).toHaveLength(1);
      return { confirmation: card };
    });
    expect(ok.confirmation).toBe(card);
    expect(ok.line).toBe(" 아직 저장하지 않았습니다. 초안을 읽어 보고 확인 카드를 누르면 학생 기록 「진로 희망」에 저장됩니다.");
    const no = await saveArchiveDraft({ ctx: { pageContext: { archiveLabel: "진로 희망" } }, draft }, async () => ({ summary: "권한이 없습니다." }));
    expect(no.line).toContain("학생 기록 「진로 희망」에는 아직 넣지 않았습니다(권한이 없습니다.)");
  });

  test("학생 기록 이야기나 학생 기록 화면일 때만 저장 도구를 싣는다", () => {
    const { boardWorkDeps } = jest.requireActual("../../routing/rules/intent.js");
    const on = (args) => saveStudentRecords.include({ mode: "chat", ...boardWorkDeps(args) });
    expect(on({ message: "김하늘 진로 희망에 수의사 넣어 줘" })).toBe(true);
    expect(on({ message: "가학생 상담 기록에 한 줄 넣어 줘" })).toBe(true);
    expect(on({ message: "행동특성 초안 저장해 줘" })).toBe(true);
    expect(on({ message: "이거 저장해 줘", pageContext: { pageType: "archive" } })).toBe(true);
    expect(on({ message: "보드에 공지 올려 줘" })).toBe(false);
    expect(on({ message: "내일 회의 기록해 줘" })).toBe(false);
  });
});
