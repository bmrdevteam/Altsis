/**
 * 학생 기록 합치기 계산(services/archiveMerge.js): 두 사람이 같은 때에 읽고 따로 고쳐도 서로의 글이 남는지.
 */
import {
  adoptRowIds,
  diffArchiveData,
  invalidChange,
  mergeArchiveData,
  ROW_ID,
  sameCell,
  withoutRowIds,
  withRowIds,
} from "../../src/services/archiveMerge.js";

const opinion = { label: "종합의견", dataType: "object", fields: [{ label: "1학기" }, { label: "2학기" }, { label: "사진", type: "file-image" }] };
const service = { label: "봉사활동실적", dataType: "array", fields: [{ label: "날짜" }, { label: "내용" }] };
const row = (날짜, 내용) => ({ 날짜, 내용 });

/** 고친 사람의 화면: base를 읽어 change로 고친 뒤 바뀐 것만 만든다. */
const edit = (item, base, change) => diffArchiveData(item, base, change(structuredClone(base)));

describe("한 줄 기록", () => {
  test("서로 다른 칸을 고치면 둘 다 남는다", () => {
    const base = { "1학기": "처음", "2학기": "" };
    const first = edit(opinion, base, (data) => ({ ...data, "1학기": "김교사 글" }));
    const second = edit(opinion, base, (data) => ({ ...data, "2학기": "이교사 글" }));
    const saved = mergeArchiveData(opinion, base, first).next;
    expect(mergeArchiveData(opinion, saved, second)).toEqual({ next: { "1학기": "김교사 글", "2학기": "이교사 글" }, conflicts: [] });
  });

  test("같은 칸을 다르게 쓰면 두 값을 돌려준다. 같은 글이면 충돌이 아니다", () => {
    const base = { "1학기": "처음" };
    const mine = edit(opinion, base, () => ({ "1학기": "내 글" }));
    expect(mergeArchiveData(opinion, { "1학기": "먼저 저장된 글" }, mine).conflicts).toEqual([
      { kind: "cell", rowId: undefined, field: "1학기", mine: "내 글", theirs: "먼저 저장된 글" },
    ]);
    expect(mergeArchiveData(opinion, { "1학기": "내 글" }, mine).conflicts).toEqual([]);
  });

  test("상대 값을 보고 내 글을 고르면(base를 그 값으로) 저장된다", () => {
    const changes = { edited: [{ base: { "1학기": "먼저 저장된 글" }, values: { "1학기": "내 글" } }] };
    expect(mergeArchiveData(opinion, { "1학기": "먼저 저장된 글" }, changes).next).toEqual({ "1학기": "내 글" });
  });

  test("파일은 파일로 견준다: 서명 주소만 다르면 바뀐 것이 아니고, 비우면 칸을 지운다", () => {
    const photo = { key: "a.png", preSignedUrl: "old" };
    expect(edit(opinion, { 사진: photo }, () => ({ 사진: { ...photo, preSignedUrl: "new" } })).edited).toEqual([]);
    const removed = edit(opinion, { 사진: photo, "1학기": "글" }, () => ({ "1학기": "글" }));
    expect(mergeArchiveData(opinion, { 사진: photo, "1학기": "글" }, removed).next).toEqual({ "1학기": "글" });
  });

  test("기록이 아직 없어도 저장된다", () => {
    const changes = edit(opinion, {}, () => ({ "1학기": "글" }));
    expect(mergeArchiveData(opinion, undefined, changes).next).toEqual({ "1학기": "글" });
  });
});

describe("여러 줄 기록", () => {
  // 번호가 없던 옛 기록
  const stored = [row("3/1", "청소"), row("4/1", "급식"), row("5/1", "도서")];
  const read = () => withRowIds(stored);

  test("옛 줄의 번호는 언제 만들어도 같고, 내용이 같은 줄끼리도 다르다", () => {
    expect(read()).toEqual(read());
    const twins = withRowIds([row("3/1", "청소"), row("3/1", "청소")]);
    expect(twins[0][ROW_ID]).not.toBe(twins[1][ROW_ID]);
    expect(withRowIds(withRowIds(stored))).toEqual(read());
    expect(withoutRowIds(read())).toEqual(stored);
  });

  test("둘이 한 줄씩 더하면 두 줄 다 남는다", () => {
    const first = edit(service, read(), (rows) => [...rows, row("6/1", "김교사")]);
    const second = edit(service, read(), (rows) => [...rows, row("6/2", "이교사")]);
    const saved = mergeArchiveData(service, stored, first).next;
    const { next, conflicts } = mergeArchiveData(service, saved, second);
    expect(conflicts).toEqual([]);
    expect(withoutRowIds(next)).toEqual([...stored, row("6/1", "김교사"), row("6/2", "이교사")]);
  });

  test("한 사람이 앞줄을 지우고 다른 사람이 뒷줄을 고치면, 고친 글이 제 줄에 들어간다", () => {
    const removeFirst = edit(service, read(), (rows) => rows.slice(1));
    const editLast = edit(service, read(), (rows) => rows.map((one, i) => (i === 2 ? { ...one, 내용: "도서관 정리" } : one)));
    const saved = mergeArchiveData(service, stored, removeFirst).next;
    expect(withoutRowIds(mergeArchiveData(service, saved, editLast).next)).toEqual([row("4/1", "급식"), row("5/1", "도서관 정리")]);
  });

  test("번호를 모르는 저장이 앞줄을 지워 번호가 달라져도 내용으로 찾는다", () => {
    const editLast = edit(service, read(), (rows) => rows.map((one, i) => (i === 2 ? { ...one, 내용: "도서관 정리" } : one)));
    const { next, conflicts } = mergeArchiveData(service, stored.slice(1), editLast);
    expect(conflicts).toEqual([]);
    expect(withoutRowIds(next)).toEqual([row("4/1", "급식"), row("5/1", "도서관 정리")]);
  });

  test("같은 줄의 다른 칸은 합치고, 같은 칸은 두 값을 돌려준다", () => {
    const date = edit(service, read(), (rows) => rows.map((one, i) => (i === 0 ? { ...one, 날짜: "3/2" } : one)));
    const text = edit(service, read(), (rows) => rows.map((one, i) => (i === 0 ? { ...one, 내용: "교실 청소" } : one)));
    const other = edit(service, read(), (rows) => rows.map((one, i) => (i === 0 ? { ...one, 내용: "복도 청소" } : one)));
    const saved = mergeArchiveData(service, mergeArchiveData(service, stored, date).next, text);
    expect(withoutRowIds(saved.next)[0]).toEqual(row("3/2", "교실 청소"));
    expect(mergeArchiveData(service, saved.next, other).conflicts).toEqual([
      { kind: "cell", rowId: read()[0][ROW_ID], field: "내용", mine: "복도 청소", theirs: "교실 청소" },
    ]);
  });

  test("다른 사람이 지운 줄을 고쳤거나, 다른 사람이 고친 줄을 지우면 묻는다", () => {
    const remove = edit(service, read(), (rows) => rows.slice(1));
    const change = edit(service, read(), (rows) => rows.map((one, i) => (i === 0 ? { ...one, 내용: "교실 청소" } : one)));
    const rowId = read()[0][ROW_ID];
    expect(mergeArchiveData(service, mergeArchiveData(service, stored, remove).next, change).conflicts).toEqual([
      { kind: "rowRemoved", rowId, mine: { 내용: "교실 청소" }, theirs: null },
    ]);
    expect(mergeArchiveData(service, mergeArchiveData(service, stored, change).next, remove).conflicts).toEqual([
      { kind: "rowChanged", rowId, mine: null, theirs: row("3/1", "교실 청소") },
    ]);
  });

  test("둘이 같은 줄을 지우면 한 번만 지운다. 내용이 같은 다른 줄은 남는다", () => {
    const twins = [row("3/1", "청소"), row("3/1", "청소")];
    const remove = edit(service, withRowIds(twins), (rows) => rows.slice(1));
    const saved = mergeArchiveData(service, twins, remove).next;
    expect(withoutRowIds(mergeArchiveData(service, saved, remove).next)).toEqual([row("3/1", "청소")]);
  });

  test("같은 저장이 두 번 와도 더한 줄은 하나다", () => {
    const add = edit(service, read(), (rows) => [...rows, row("6/1", "김교사")]);
    const once = mergeArchiveData(service, stored, add).next;
    expect(mergeArchiveData(service, once, add)).toEqual({ next: once, conflicts: [] });
  });

  test("줄 차례를 바꿔도 그새 다른 사람이 더한 줄은 남는다", () => {
    const [a, b, c] = read();
    const added = { ...row("6/1", "이교사"), [ROW_ID]: "new-row-0001" };
    const { next } = mergeArchiveData(service, [a, b, c, added], { order: [c, a, b].map((one) => one[ROW_ID]) });
    expect(next).toEqual([c, a, b, added]);
  });
});

test("항목 전체를 보내는 옛 탭의 저장에도 줄 번호를 이어, 새 화면이 아는 줄을 잃지 않는다", () => {
  const stored = withRowIds([row("3/1", "청소"), row("4/1", "급식")]);
  const next = adoptRowIds(stored, [row("3/1", "교실 청소"), row("4/1", "급식"), row("5/1", "도서")]);
  expect(next.slice(0, 2).map((one) => one[ROW_ID])).toEqual(stored.map((one) => one[ROW_ID]));
  expect(new Set(next.map((one) => one[ROW_ID])).size).toBe(3);
  expect(withoutRowIds(next)).toEqual([row("3/1", "교실 청소"), row("4/1", "급식"), row("5/1", "도서")]);
});

test("빈칸끼리, 숫자와 숫자 글은 같은 값이다", () => {
  expect(sameCell(undefined, "")).toBe(true);
  expect(sameCell(null, 0)).toBe(false);
  expect(sameCell(3, "3")).toBe(true);
  expect(sameCell("3", { key: "3" })).toBe(false);
});

test("모양이 틀리거나 양식에 없는 칸은 받지 않는다", () => {
  const values = { 내용: "글" };
  expect(invalidChange(service, { added: [{ rowId: "row-id-01", values }] })).toBeNull();
  expect(invalidChange(service, { added: [{ values }] })).toBe("changes");
  expect(invalidChange(service, { edited: "x" })).toBe("changes");
  expect(invalidChange(service, [])).toBe("changes");
  expect(invalidChange(service, { edited: [{ rowId: "row-id-01", values: { 비고: "글" } }] })).toBe("비고");
  expect(invalidChange(service, { added: [{ rowId: "row-id-01", values: JSON.parse('{"__proto__": {"a": 1}}') }] })).toBe("__proto__");
  expect(invalidChange(opinion, { edited: [{ base: {}, values: { "1학기": "글" } }] })).toBeNull();
  expect(invalidChange(opinion, { added: [{ rowId: "row-id-01", values: {} }] })).toBe("changes");
});
