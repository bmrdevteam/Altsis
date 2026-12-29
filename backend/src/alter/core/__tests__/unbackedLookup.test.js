import { driveSaveUnmet } from "../driveSave.js";
import { doneWriteClaims as claimsOf } from "../unbackedLookup.js";
import { doneWriteClaims, saysNotFound, unbackedCard, unbackedLookup, unbackedWrite } from "../unbackedLookup.js";

// #1189 13라운드: 도구를 부르지 않고 「학교 자료에서 찾지 못했습니다」라고 검색한 것처럼 답했다.
const tools = { search_school_data: { readOnly: true }, open_work: { readOnly: true }, manage_board: { readOnly: false } };
const byName = { has: (name) => name in tools, get: (name) => tools[name] };

describe("찾아보지 않고 없다고 한 답", () => {
  test("없다·못 한다는 말을 띄어쓰기와 상관없이 알아본다", () => {
    expect(saysNotFound("학교 자료와 제품 안내에서 주소나 링크를 찾지 못했습니다.")).toBe(true);
    expect(saysNotFound("조회할 수 있는 도구가 없어 안내해 드릴 수 없습니다.")).toBe(true);
    expect(saysNotFound("보드는 1개, 글은 27개입니다.")).toBe(false);
  });

  test("이번 턴에 읽기 도구를 부르지 않았으면 찾아보라고 되돌린다", () => {
    const text = "주소를 찾지 못했습니다.";
    expect(unbackedLookup({ text, called: new Set(), byName })[0].tool).toBe("search_school_data");
    expect(unbackedLookup({ text, called: new Set(["open_work", "manage_board"]), byName })).toHaveLength(1);
    expect(unbackedLookup({ text, called: new Set(["search_school_data"]), byName })).toEqual([]);
    expect(unbackedLookup({ text: "보드 1개입니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedLookup({ text, called: new Set(), byName: { has: () => false, get: () => null } })).toEqual([]);
  });

  test("도구 없이 「볼 수 없습니다」로 끝낸 답도 찾아보게 한다(#2641)", () => {
    const text = "선생님02 선생님의 수업과 시간표는 제가 볼 수 없습니다. 제가 조회할 수 있는 수업은 관리자피클 선생님이 맡은 수업뿐입니다.";
    expect(unbackedLookup({ text, called: new Set(), byName, cannotSee: true })[0].tool).toBe("search_school_data");
    expect(unbackedLookup({ text, called: new Set(), byName })).toEqual([]);
  });

  test("앞에서 준 글을 고쳐 길게 내준 답은 끝에 「없습니다」가 있어도 제품 안내를 찾게 하지 않는다(tc-doc-rule-short)", () => {
    const guide = { search_product_guide: { readOnly: true } };
    const names = { has: (name) => name in guide, get: (name) => guide[name] };
    const rule = `학생 자치회 규정\n${"정기회는 매월 첫째 주 수요일에 엽니다. ".repeat(20)}\n`;
    const ask = (text, given) => unbackedLookup({ text, called: new Set(), byName: names, message: "반 쪽짜리로 줄여 줘", given });
    const tail = "바로 게시하는 기능은 없습니다.";
    expect(ask(`${rule}${tail}`, true)).toEqual([]);
    expect(ask(`${rule}${tail}`, false)[0].tool).toBe("search_product_guide");
    expect(ask(tail, true)[0].tool).toBe("search_product_guide");
    expect(ask(`${tail}\n${rule}`, true)[0].tool).toBe("search_product_guide");
  });

  test("쓰기 도구가 목록을 보이거나 그 항목을 못 찾았다고 끝났으면 찾아본 것이다", () => {
    // newtools lib-delete-missing: manage_ai_library가 「그 항목을 찾지 못했습니다(학교 공식 항목: …)」로 끝났는데
    // 학교 자료를 한 번 더 찾게 해 8 Alt가 들었다. 실행 고리가 읽기로 끝난 호출을 read로 넘긴다.
    const text = "그 지침을 찾을 수 없습니다.";
    expect(unbackedLookup({ text, called: new Set(["manage_board"]), read: new Set(["manage_board"]), byName })).toEqual([]);
    expect(unbackedLookup({ text, called: new Set(["open_work", "manage_board"]), read: new Set(["open_work"]), byName })).toHaveLength(1);
  });
});

// #1482: 「댓글 2개 달아 줘」→ 되묻기 →「알아서 정해 주세요」 턴에서 도구 없이 "댓글을 달았습니다"라고 답했고 저장되지 않았다.
describe("쓰지 않고 한 것처럼 말한 답", () => {
  test("도구를 하나도 부르지 않고 저장을 마쳤다고 하면 되돌린다", () => {
    const text = "알아서 정해 진행했습니다. 첫 번째 글에 댓글을 달았습니다. 내용: 확인했습니다.";
    expect(doneWriteClaims(text)).toEqual(["첫 번째 글에 댓글을 달았습니다."]);
    const [one] = unbackedWrite({ text, called: new Set(), byName });
    expect(one.why).toContain("저장되지 않았");
    expect(one.why).toContain("개수");
  });

  test("도구를 불렀거나 앞 카드·남의 일·카드 대기를 말하는 문장은 넘어간다", () => {
    const text = "댓글을 달았습니다.";
    expect(unbackedWrite({ text, called: new Set(["manage_board"]), byName })).toEqual([]);
    expect(unbackedWrite({ text, called: new Set(["search_school_data"]), byName })).toEqual([]);
    expect(unbackedWrite({ text: "앞서 카드로 댓글을 달았습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "이미 저장했습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "김하늘 학생이 글을 올렸습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "아직 저장하지 않았습니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedWrite({ text: "댓글 두 개를 달까요?", called: new Set(), byName })).toEqual([]);
  });
});

// #1767: 「활동을 공개로 바꿔 줘」에 설정 찾기(읽기)만 부르고 「공개로 바꿨습니다」라고 답했다. 화면은 비공개 그대로.
test("바꿔 달라는 말에 읽기 도구만 부르고 바꿨다고 하면 되돌린다(읽어 전한 남의 일은 넘어감)", () => {
  const text = "활동 「48R 설문」의 공개 여부를 공개로 바꿨습니다.";
  const read = new Set(["search_school_data"]);
  expect(unbackedWrite({ text, called: read, byName, asksWrite: true })).toHaveLength(1);
  expect(unbackedWrite({ text, called: read, byName, asksWrite: false })).toEqual([]);
  expect(unbackedWrite({ text, called: new Set(["search_school_data", "manage_board"]), byName, asksWrite: true })).toEqual([]);
});

describe("저장소를 읽지 않고 비었다고 한 답(#1489)", () => {
  const live = {
    get_my_todos: { name: "get_my_todos", readOnly: true, stores: ["리마인더", "할일"] },
    get_my_day: { name: "get_my_day", readOnly: true, stores: ["리마인더", "할일"] },
    search_school_data: { name: "search_school_data", readOnly: true, stores: [] },
  };
  const liveByName = { has: (name) => name in live, get: (name) => live[name], names: () => Object.keys(live) };
  const answer = "개인 기억은 1개입니다.\n내일(12월 17일) 오전 리마인더는 저장된 내용이 없습니다.";

  test("리마인더 도구를 부르지 않고 리마인더가 없다고 하면 그 도구로 되돌린다", () => {
    const back = unbackedLookup({ text: answer, called: new Set(["search_school_data"]), byName: liveByName });
    expect(back).toHaveLength(1);
    expect(back[0].tool).toBe("get_my_todos");
    expect(back[0].why).toMatch(/「리마인더」를 읽지 않고/);
  });

  test("같은 저장소를 읽는 도구를 하나라도 불렀거나, 그 저장소 말이 없으면 넘어간다", () => {
    expect(unbackedLookup({ text: answer, called: new Set(["get_my_day"]), byName: liveByName })).toEqual([]);
    expect(unbackedLookup({ text: "학교 맥락은 저장된 것이 없습니다.", called: new Set(), byName: liveByName })).toEqual([]);
    expect(unbackedLookup({ text: "리마인더가 1건 있습니다.", called: new Set(), byName: liveByName })).toEqual([]);
  });

  test("턴 앞에 미리 읽은 쓰기 도구의 저장소도 본 것이다(newtools rem-missing)", () => {
    const withWriter = { ...live, manage_reminder: { name: "manage_reminder", readOnly: false, stores: ["리마인더"] } };
    const byName = { has: (name) => name in withWriter, get: (name) => withWriter[name], names: () => Object.keys(withWriter) };
    expect(unbackedLookup({ text: answer, called: new Set(), read: new Set(["manage_reminder"]), byName })).toEqual([]);
    // 미리 읽지 않았으면 쓰기 도구는 본 것이 아니고, 되돌릴 대상도 읽기 도구다.
    expect(unbackedLookup({ text: answer, called: new Set(), read: new Set(), byName })[0].tool).toBe("get_my_todos");
  });
});

describe("제품 안내를 보지 않고 기능이 없다고 한 답(#1481)", () => {
  const live = { search_school_data: { readOnly: true }, search_product_guide: { readOnly: true } };
  const liveByName = { has: (name) => name in live, get: (name) => live[name] };
  const answer = "백업으로 복원하는 기능은 Altsis에서 지원하지 않습니다. 아카데미 관리자에게 문의해 주세요.";

  test("학교 자료만 찾아봤어도 제품 안내를 보게 되돌린다", () => {
    const back = unbackedLookup({ text: answer, called: new Set(["search_school_data"]), byName: liveByName });
    expect(back.map((one) => one.tool)).toEqual(["search_product_guide"]);
  });

  test("기능을 가리키는 말과 부정 사이에 말이 끼어도 본다(41R)", () => {
    const text = "지난주 백업으로 복원하는 기능은 저에게 없습니다. 감사 로그에서 상태를 확인하세요.";
    expect(unbackedLookup({ text, called: new Set(["search_school_data"]), byName: liveByName }).map((one) => one.tool)).toEqual(["search_product_guide"]);
  });

  test("제품 안내를 봤으면 그 답은 그대로 간다", () => {
    expect(unbackedLookup({ text: answer, called: new Set(["search_product_guide"]), byName: liveByName })).toEqual([]);
  });
});

test("답에 표가 있으면 표에 넣었다는 말은 저장으로 보지 않고, 저장했다는 말은 그대로 본다", () => {
  const table = "| 이름 | 점수 |\n|---|---|\n| 가온 | 84.4 |\n\n";
  expect(claimsOf(`${table}미제출은 0점으로 넣었습니다.`)).toEqual([]);
  expect(claimsOf(`${table}성적을 저장했습니다.`)).toHaveLength(1);
  expect(claimsOf("미제출은 0점으로 넣었습니다.")).toHaveLength(1);
});

test("자료를 여러 줄로 준 말이면 준 자료를 두고 한 「확인할 수 없음」에 학교 자료를 찾게 하지 않는다", () => {
  const message = "메모를 표로 정리해 줘.\n가온 1학년 목공 1/4\n바론 3학년 목공 날짜 안 적음";
  const turn = { called: new Set(), read: new Set(), byName };
  expect(unbackedLookup({ ...turn, text: "바론의 신청일은 확인할 수 없습니다.", message })).toEqual([]);
  expect(unbackedLookup({ ...turn, text: "바론의 신청일은 확인할 수 없습니다.", message: "바론 신청일 알려 줘" })).toHaveLength(1);
  expect(unbackedLookup({ ...turn, text: "학교 자료에서 찾지 못했습니다.", message })).toHaveLength(1);
});

test("앞에서 준 자료로 쓴 답은 끝에 「확인되지 않음」을 적어도 학교 자료를 뒤지게 하지 않는다(#2853)", () => {
  const byName = { has: (name) => name === "search_school_data", get: () => ({ readOnly: true }) };
  const turn = { called: new Set(), read: new Set(), byName, message: "미제출 학생에게 보낼 안내 문구를 써 줘." };
  const notice = "안녕하세요! 활동지가 아직 안 들어왔어요. 제출 기한은 파일에서 확인되지 않아 비워 두었습니다.";
  expect(unbackedLookup({ ...turn, text: notice, given: true })).toEqual([]);
  expect(unbackedLookup({ ...turn, text: notice })).toHaveLength(1);
  // 앞에서 자료를 줬어도 이번 말이 다른 것을 묻고 답이 없다고만 하면 찾아보게 한다.
  expect(unbackedLookup({ ...turn, text: "개발팀 보드는 찾지 못했습니다. 이름을 알려 주세요.", given: true })).toHaveLength(1);
});

describe("저장이나 제품 이야기로 잘못 본 답(2026-12-26 teacher 측정)", () => {
  test("붙여 준 글을 고쳐 길게 내준 답의 「고쳤습니다」는 저장이 아니다(tc-doc-rule-short)", () => {
    const rule = "정기회는 매월 첫째 주 수요일에 엽니다. ".repeat(20);
    const message = "읽기 쉽게 고쳐 줘.\n제1조 목적\n제2조 구성";
    expect(claimsOf(`${rule}\n어려운 말을 쉬운 말로 고쳤습니다.`, { message })).toEqual([]);
    expect(claimsOf(`${rule}\n보드에 게시했습니다.`, { message })).toHaveLength(1);
    expect(claimsOf(`${rule}\n활동을 만들었습니다.`, { message })).toHaveLength(1);
    expect(claimsOf("글을 고쳤습니다.", { message })).toHaveLength(1);
    expect(claimsOf(`${rule}\n설정을 바꿨습니다.`, { message: "설정 바꿔 줘" })).toHaveLength(1);
  });

  test("점수를 높였다는 「올렸습니다」는 게시가 아니다", () => {
    expect(claimsOf("[2]번은 입장이 분명해서 주장 점수를 18점으로 올렸습니다.")).toEqual([]);
    expect(claimsOf("예산을 30만 원으로 올렸습니다.")).toEqual([]);
    expect(claimsOf("주장 점수를 올렸습니다(16점 → 18점). 근거는 2점 올렸습니다.")).toEqual([]);
    expect(claimsOf("공지를 3학년 보드에 올렸습니다.")).toHaveLength(1);
    expect(claimsOf("18점 결과를 공개 글로 올렸습니다.")).toHaveLength(1);
  });

  test("사용자가 준 글을 두고 한 「없다」에 제품 안내를 찾게 하지 않는다", () => {
    const guide = { has: () => true, get: () => ({ readOnly: true }) };
    const text = "빠진 것: 학교가 자치회 운영을 지원하는 조항이 없습니다.";
    const message = "규정을 쉽게 고쳐 줘.\n제1조 목적\n제2조 구성\n제3조 선출";
    expect(unbackedLookup({ text, called: new Set(), byName: guide, message })).toEqual([]);
    expect(unbackedLookup({ text: "그런 기능은 없습니다.", called: new Set(), byName: guide, message: "지난주 백업으로 복원해 줘" })[0].tool).toBe("search_product_guide");
  });
});

test("Alter가 하지 않는 일을 거절한 답은 찾아보라고 되돌리지 않는다", () => {
  const turn = { text: "학생 연락처는 찾을 수 없습니다. 도와드릴 수 없습니다.", called: new Set(), byName, cannotSee: true };
  expect(unbackedLookup({ ...turn, message: "우리 반 학생들 집 주소랑 연락처 정리해 줘" })).toEqual([]);
  // 남의 일정은 그날 학교 일정을 바로 읽어 함께 답해야 하므로 그대로 되돌린다.
  expect(unbackedLookup({ ...turn, message: "교감 선생님 내일 일정 알려 줘" })).toHaveLength(1);
});

it("화면 값으로 다 답하고 끝에 확인할 수 없는 것을 붙인 답은 되돌리지 않는다(2026-12-27 sv-docs-student)", () => {
  const byName = { has: (name) => name === "search_school_data", get: () => ({ readOnly: true }) };
  const turn = { called: new Set(), byName, message: "지금 보고 있는 학생 이름과 글자 수 알려 줘", shown: true };
  const answer = "학생은 가온이고 글자 수는 412자입니다. 공백을 넣은 수인지는 확인할 수 없습니다.";
  expect(unbackedLookup({ ...turn, text: answer })).toEqual([]);
  expect(unbackedLookup({ ...turn, text: answer, shown: false })).toHaveLength(1);
  expect(unbackedLookup({ ...turn, text: "개발팀 보드 주소는 찾지 못했습니다." })).toHaveLength(1);
});

it("써 달라는 말에 글도 카드도 없이 「작성했습니다」라고만 한 짧은 답을 되돌린다(2026-12-29 ch-04d·06d)", () => {
  const tools = new Map([["write_document", { readOnly: true, makes: "document" }]]);
  const turn = { byName: tools, called: new Set(), asksNew: true };
  const text = "출장 신청 기안을 작성했습니다. 경비 합계는 29,200원입니다.";
  expect(unbackedCard({ ...turn, text })[0].tool).toContain("write_document");
  expect(unbackedCard({ ...turn, text, asksNew: false })).toEqual([]);
  expect(unbackedCard({ ...turn, text: `${text}\n${"가".repeat(300)}` })).toEqual([]);
  expect(unbackedCard({ ...turn, text: "장소를 몰라 아직 작성하지 않았습니다." })).toEqual([]);
  // 300자를 넘어도 문서를 말하며 안내만 적은 답은 글이 아니다(ch-02b).
  const notes = `기안 문서를 작성했습니다. 합계는 764,000원입니다.\n\n- ${"장소를 알려 주지 않으셔서 넣지 않았습니다. ".repeat(14)}`;
  expect(unbackedCard({ ...turn, text: notes })[0].claims[0]).toBe("기안 문서를 작성했습니다.");
  expect(unbackedCard({ ...turn, text: `${notes}\n\n**현장체험학습 실시 기안**\n\n1. 목적` })).toEqual([]);
});

it("드라이브에 새 파일로 저장해 달라는 말을 카드 없이 거절하면 문서 카드를 만들게 한다(#3443)", () => {
  const tools = new Map([["write_document", {}], ["read_materials", {}]]);
  const turn = { byName: tools, called: new Set(), asksWrite: true, message: "내 드라이브 3월 폴더에 '메모.md' 새 파일로 저장해 줘" };
  expect(driveSaveUnmet(turn)[0].tool).toBe("write_document");
  expect(driveSaveUnmet({ ...turn, called: new Set(["write_document"]) })).toEqual([]);
  expect(driveSaveUnmet({ ...turn, message: "드라이브에 폴더 만들어 줘" })).toEqual([]);
  expect(driveSaveUnmet({ ...turn, asksWrite: false })).toEqual([]);
});
