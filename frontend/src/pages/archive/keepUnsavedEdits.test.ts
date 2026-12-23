import { keepUnsavedEdits } from "./keepUnsavedEdits";

const key = (r: { registration: string }) => r.registration;

test("고친 학생은 지금 값을 남기고, 나머지는 새로 읽은 값을 쓴다(#2547)", () => {
  const initial = [{ registration: "a", v: "처음" }, { registration: "b", v: "처음" }];
  const current = [{ registration: "a", v: "고친 글" }, { registration: "b", v: "처음" }];
  const loaded = [{ registration: "a", v: "처음" }]; // b를 뺐다
  const kept = keepUnsavedEdits(loaded, current, initial, key);
  expect(kept.rows).toEqual([{ registration: "a", v: "고친 글" }]);
  expect(kept.initial).toEqual([{ registration: "a", v: "처음" }]);
});

test("여러 줄 기록도 학생 단위로 남기고, 새로 고른 학생은 읽은 값을 쓴다", () => {
  const initial = [{ registration: "a", n: 1 }];
  const current = [{ registration: "a", n: 1 }, { registration: "a", n: 2 }];
  const loaded = [{ registration: "a", n: 1 }, { registration: "c", n: 9 }];
  const kept = keepUnsavedEdits(loaded, current, initial, key);
  expect(kept.rows).toEqual([{ registration: "a", n: 1 }, { registration: "a", n: 2 }, { registration: "c", n: 9 }]);
  expect(kept.initial).toEqual([{ registration: "a", n: 1 }, { registration: "c", n: 9 }]);
});
