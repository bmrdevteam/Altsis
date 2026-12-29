import {
  applyChoices,
  applyExcelObjects,
  ArchiveConflict,
  diffObject,
  diffRows,
  keepTyped,
  keepTypedRows,
  matchExcelRows,
  ROW_ID,
  takeIncoming,
  takeIncomingRows,
} from "./archiveChanges";

const opinion = [
  { label: "1학기", type: "input" },
  { label: "2학기", type: "input" },
  { label: "사진", type: "file-image" },
] as any;
const service = [
  { label: "날짜", type: "input" },
  { label: "내용", type: "input" },
] as any;
const row = (_rowId: string, 날짜: string, 내용: string) => ({ _rowId, 날짜, 내용 });

test("한 줄 기록은 고친 칸만, 고치기 전 값과 함께 보낸다", () => {
  const base = { "1학기": "처음", "2학기": "그대로", userName: "학생" };
  expect(diffObject(base, { ...base, "1학기": "고침" }, opinion)).toEqual({
    edited: [{ base: { "1학기": "처음" }, values: { "1학기": "고침" } }],
    added: [],
    removed: [],
  });
  expect(diffObject(base, { ...base, "2학기": "그대로" }, opinion)).toBeNull();
  expect(diffObject(undefined, { "1학기": "" }, opinion)).toBeNull();
});

test("파일을 지우면 빈 값으로 보내고, 서명 주소만 바뀐 것은 보내지 않는다", () => {
  const photo = { key: "a.png", preSignedUrl: "old" };
  expect(diffObject({ 사진: photo }, { 사진: undefined }, opinion)?.edited[0].values).toEqual({ 사진: null });
  expect(diffObject({ 사진: photo }, { 사진: { ...photo, preSignedUrl: "new" } }, opinion)).toBeNull();
});

test("여러 줄 기록은 고친 줄의 고친 칸, 더한 줄, 지운 줄만 보낸다", () => {
  const base = [row("a", "3/1", "청소"), row("b", "4/1", "급식"), row("c", "5/1", "도서")];
  const current = [row("b", "4/1", "급식 봉사"), row("c", "5/1", "도서"), row("d", "6/1", "새 줄")];
  expect(diffRows(base, current, service)).toEqual({
    edited: [{ rowId: "b", base: { 날짜: "4/1", 내용: "급식" }, values: { 내용: "급식 봉사" } }],
    added: [{ rowId: "d", values: { 날짜: "6/1", 내용: "새 줄" } }],
    removed: [{ rowId: "a", base: { 날짜: "3/1", 내용: "청소" } }],
  });
  expect(diffRows(base, [...base], service)).toBeNull();
});

test("줄 차례를 바꾸면 차례를 보낸다", () => {
  const [a, b] = [row("a", "3/1", "청소"), row("b", "4/1", "급식")];
  expect(diffRows([a, b], [b, a], service)?.order).toEqual(["b", "a"]);
});

test("여러 줄 기록의 파일도 바뀌면 보내고, 엑셀은 있던 파일을 그대로 둔다", () => {
  const fields = [...service, { label: "확인서", type: "file" }] as any;
  const [old, next] = [{ key: "a.pdf" }, { key: "b.pdf" }];
  const base = [{ _id: "s1", ...row("a", "3/1", "청소"), 확인서: old }];
  expect(diffRows(base, [{ ...base[0], 확인서: next }], fields)?.edited).toEqual([
    { rowId: "a", base: { 날짜: "3/1", 내용: "청소", 확인서: old }, values: { 확인서: next } },
  ]);
  const [matched] = matchExcelRows([{ _id: "s1", ...row("a", "3/1", "교실 청소") }], base, fields);
  expect(matched).toMatchObject({ 내용: "교실 청소", 확인서: old });
});

describe("다른 사람이 저장한 값 받기", () => {
  test("내가 고치던 칸은 남기고 나머지 칸은 새 값으로 바꾼다. 고치기 전 값도 그대로라 저장할 때 겹침을 안다", () => {
    const { row: next, base } = takeIncoming(
      { "1학기": "이교사 글", "2학기": "이교사 글" },
      { "1학기": "처음", "2학기": "" },
      { "1학기": "내 글", "2학기": "" },
      opinion
    );
    expect(next).toEqual({ "1학기": "내 글", "2학기": "이교사 글" });
    expect(base).toEqual({ "1학기": "처음", "2학기": "이교사 글" });
  });

  test("새 줄은 들어오고 지운 줄은 빠지며, 저장하지 않은 내 줄은 남는다", () => {
    const base = [row("a", "3/1", "청소"), row("b", "4/1", "급식"), row("c", "5/1", "도서"), row("d", "6/1", "숲")];
    const now = [base[0], row("b", "4/1", "내가 고침"), base[2], row("mine", "7/1", "내 새 줄")]; // d는 내가 지웠다
    const loaded = [row("a", "3/1", "교실 청소"), base[3], row("other", "8/1", "이교사 줄")]; // b와 c는 다른 사람이 지웠다
    const next = takeIncomingRows(loaded, base, now, service);
    expect(next.rows).toEqual([loaded[0], loaded[2], now[1], now[3]]);
    expect(diffRows(next.base, next.rows, service)).toMatchObject({
      edited: [{ rowId: "b", base: { 내용: "급식" }, values: { 내용: "내가 고침" } }],
      added: [{ rowId: "mine" }],
      removed: [{ rowId: "d" }],
    });
  });
});

describe("고른 글로 다시 보내기", () => {
  const changes = {
    edited: [{ rowId: "a", base: { 날짜: "3/1", 내용: "청소" }, values: { 날짜: "3/2", 내용: "내 글" } }],
    added: [],
    removed: [{ rowId: "b", base: { 날짜: "4/1", 내용: "급식" } }],
  };
  const cell: ArchiveConflict = { kind: "cell", rowId: "a", field: "내용", mine: "내 글", theirs: "먼저 저장된 글" };

  test("내 글을 고르면 방금 본 상대 값 위에 쓰고, 상대 글을 고르면 그 칸만 뺀다", () => {
    expect(applyChoices(changes, [cell], ["mine"]).edited[0]).toEqual({
      rowId: "a",
      base: { 날짜: "3/1", 내용: "먼저 저장된 글" },
      values: { 날짜: "3/2", 내용: "내 글" },
    });
    expect(applyChoices(changes, [cell], ["theirs"]).edited[0].values).toEqual({ 날짜: "3/2" });
    expect(changes.edited[0].values.내용).toBe("내 글");
  });

  test("다른 사람이 지운 줄을 고쳤으면 되살리거나 지운 채로 둔다", () => {
    const gone: ArchiveConflict = { kind: "rowRemoved", rowId: "a", mine: {}, theirs: null };
    expect(applyChoices(changes, [gone], ["mine"])).toMatchObject({
      edited: [],
      added: [{ rowId: "a", values: { 날짜: "3/2", 내용: "내 글" } }],
    });
    expect(applyChoices(changes, [gone], ["theirs"])).toMatchObject({ edited: [], added: [] });
  });

  test("다른 사람이 고친 줄을 지웠으면 본 값으로 지우거나 남긴다", () => {
    const theirs = { 날짜: "4/1", 내용: "급식 봉사" };
    const changed: ArchiveConflict = { kind: "rowChanged", rowId: "b", mine: null, theirs };
    expect(applyChoices(changes, [changed], ["mine"]).removed).toEqual([{ rowId: "b", base: theirs }]);
    expect(applyChoices(changes, [changed], ["theirs"]).removed).toEqual([]);
  });
});

describe("엑셀", () => {
  const base = [
    { _id: "s1", userName: "가", ...row("a", "3/1", "청소") },
    { _id: "s1", userName: "가", ...row("b", "4/1", "급식") },
  ];

  test("번호로 줄을 잇고, 복사해 더한 줄은 새 줄이 된다", () => {
    const [first, copied, second] = matchExcelRows(
      [
        { _id: "s1", ...row("a", "3/1", "교실 청소") },
        { _id: "s1", ...row("a", "6/1", "새 줄") },
        { _id: "s1", ...row("b", "4/1", "급식") },
      ],
      base,
      service
    );
    expect(first).toMatchObject({ _rowId: "a", 내용: "교실 청소", userName: "가" });
    expect(copied._rowId).not.toBe("a");
    expect(second._rowId).toBe("b");
  });

  test("번호 열이 없는 옛 파일은 내용이 같은 줄에 잇는다", () => {
    const [same, changed] = matchExcelRows(
      [
        { _id: "s1", 날짜: "4/1", 내용: "급식" },
        { _id: "s1", 날짜: "3/1", 내용: "교실 청소" },
      ],
      base,
      service
    );
    expect(same._rowId).toBe("b");
    expect(changed._rowId).not.toBe("a");
  });

  test("한 줄 기록은 엑셀에 있는 학생의 글 칸만 바꾸고 파일과 나머지 학생은 그대로 둔다", () => {
    const photo = { key: "a.png" };
    const list = [
      { _id: "s1", "1학기": "처음", "2학기": "글", 사진: photo },
      { _id: "s2", "1학기": "둘째", "2학기": "" },
    ];
    expect(applyExcelObjects([{ _id: "s1", "1학기": "엑셀" }], list, opinion)).toEqual([
      { _id: "s1", "1학기": "엑셀", "2학기": null, 사진: photo },
      list[1],
    ]);
  });
});

test("저장하는 동안 더 쓴 칸은 남고, 다른 사람이 저장한 칸도 들어온다", () => {
  const two = [{ label: "1학기", type: "input" }, { label: "2학기", type: "input" }];
  const sent = { "1학기": "내 글", "2학기": "" };
  const now = { "1학기": "내 글을 더 씀", "2학기": "" };
  expect(keepTyped({ "1학기": "내 글", "2학기": "이교사" }, sent, now, two)).toEqual({ "1학기": "내 글을 더 씀", "2학기": "이교사" });
});

test("저장하는 동안 더한 줄은 남고, 지운 줄은 되살아나지 않는다", () => {
  const one = [{ label: "내용", type: "input" }];
  const row = (id: string, 내용: string) => ({ [ROW_ID]: id, 내용 });
  const sent = [row("a", "가"), row("b", "나")];
  const now = [row("a", "가 더"), row("c", "다")];
  const saved = [row("a", "가"), row("b", "나"), row("other", "이교사 줄")];
  expect(keepTypedRows(saved, sent, now, one)).toEqual([row("a", "가 더"), row("other", "이교사 줄"), row("c", "다")]);
});
