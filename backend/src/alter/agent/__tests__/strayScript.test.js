import { fixStrayScript, onlyWordsChanged, strayWords } from "../strayScript.js";

const answer = "보관함에서 양식을 찾을 수 있어요. доступ 가능한 양식이 없으면 담당 선생님께 여쭤 보세요.";

describe("한국어 답에 섞인 다른 문자 낱말(2026-12-11 8차: 'доступ 가능한 양식')", () => {
  test("찾는다. 사용자가 그 문자로 물었거나 영어 답이면 보지 않는다", () => {
    expect(strayWords(answer, "보관함은 어디 있어?")).toEqual(["доступ"]);
    expect(strayWords(answer, "доступ 뜻이 뭐야?")).toEqual([]);
    expect(strayWords("The form is in the archive. доступ", "where?")).toEqual([]);
    expect(strayWords("2026학년도 수업 표입니다.", "")).toEqual([]);
  });

  test("낱말 자리만 바꾼 글만 받는다", () => {
    const good = answer.replace("доступ", "접근");
    expect(onlyWordsChanged(answer, good, ["доступ"])).toBe(true);
    expect(onlyWordsChanged(answer, `${good} 덧붙인 말`, ["доступ"])).toBe(false);
    expect(onlyWordsChanged(answer, answer, ["доступ"])).toBe(false);
  });

  test("모델이 고친 글이 맞으면 쓰고, 다른 곳까지 바꿨거나 실패하면 원래 글", async () => {
    const fixed = answer.replace("доступ", "접근");
    const ok = async () => ({ text: fixed });
    expect(await fixStrayScript({ text: answer, message: "", generate: ok })).toBe(fixed);
    const rewrote = async () => ({ text: "양식은 보관함에 있습니다." });
    expect(await fixStrayScript({ text: answer, message: "", generate: rewrote })).toBe(answer);
    const fail = async () => {
      throw new Error("x");
    };
    expect(await fixStrayScript({ text: answer, message: "", generate: fail })).toBe(answer);
    let called = false;
    await fixStrayScript({ text: "깨끗한 한국어 답입니다.", generate: async () => ((called = true), { text: "" }) });
    expect(called).toBe(false);
  });
});

describe("한국어 글에 섞인 한자말", () => {
  test("괄호 없는 두 글자 넘는 한자만 찾고, 병기와 한자를 묻는 말은 둔다", () => {
    expect(strayWords("틀린 문제를 스스로 점검하는 習慣이 잘 자리 잡았어요.")).toEqual(["習慣"]);
    expect(strayWords("틀린 문제를 스스로 점검하는 습관(習慣)이 잘 자리 잡았어요.")).toEqual([]);
    expect(strayWords("패턴을 이루는 기본 단위 图형입니다.")).toEqual(["图"]);
    expect(strayWords("학기 말에 보는 단元 평가입니다.")).toEqual(["元"]);
    expect(strayWords("단위는 도형(圖形)이라고 부릅니다.")).toEqual([]);
    expect(strayWords("습관은 習慣으로 씁니다.", "습관을 한자로 어떻게 써?")).toEqual([]);
  });
});

test("바른 낱말을 괄호에 적어 둔 섞인 말은 모델 없이 고친다(2026-12-26 챗봇 3차)", async () => {
  const generate = jest.fn();
  expect(await fixStrayScript({ text: "교务(교무) 담당 부서에 물어보세요.", generate })).toBe("교무 담당 부서에 물어보세요.");
  expect(generate).not.toHaveBeenCalled();
  expect(await fixStrayScript({ text: "敎務(교무) 담당 부서에 물어보세요.", generate: async () => ({ text: "" }) })).toBe("敎務(교무) 담당 부서에 물어보세요.");
});

test("괄호 안 끝에 섞인 한자말도 찾는다(2026-12-26 tc-test-pair)", () => {
  expect(strayWords("서술형 문항은 (학생들의 感情) 내용을 묻습니다.")).toEqual(["感情"]);
  expect(strayWords("개혁 내용을 담은 정강(政綱)을 내놓았고 한 박(大拍)을 칩니다.")).toEqual([]);
});

test("한글 낱말 가운데가 영어로 바뀐 것을 찾고, 영어 낱말·파일 이름은 둔다(2026-12-26 챗봇 4차)", async () => {
  const text = "근거를 물어 논point의 타당성을 점검함.";
  expect(strayWords(text)).toEqual(["논point"]);
  expect(await fixStrayScript({ text, generate: async () => ({ text: "근거를 물어 논점의 타당성을 점검함." }) })).toBe("근거를 물어 논점의 타당성을 점검함.");
  expect(strayWords("자료를 PDF로 받고 exit ticket을 쓰고 chat에서 물어보세요. 결과pdf와 수업안final.docx도 있습니다.")).toEqual([]);
  expect(strayWords("제목은 「봄show」입니다.", "봄show 안내문 써 줘")).toEqual([]);
});

test("홀로 선 그리스 글자는 단위·수식 기호라 두고, 그리스 낱말은 찾는다(2026-12-26 tc-test-items)", async () => {
  expect(strayWords("저항이 10 Ω인 전열선이고 넓이는 πr²이며 온도 변화는 ΔT입니다.")).toEqual([]);
  expect(strayWords("양식은 λόγος 보관함에 있습니다.")).toEqual(["λόγος"]);
  const text = "저항이 10 Ω인 전열선을 доступ 하세요.";
  expect(await fixStrayScript({ text, generate: async () => ({ text: text.replace("доступ", "연결") }) })).toBe("저항이 10 Ω인 전열선을 연결 하세요.");
});

test("수 뒤에 홀로 선 한자 단위는 묻지 않고 바꾼다", async () => {
  expect(await fixStrayScript({ text: "도입 (5分)에는 지난 내용을 묻고 전개 (32分)에는 조사합니다." })).toBe("도입 (5분)에는 지난 내용을 묻고 전개 (32분)에는 조사합니다.");
  expect(await fixStrayScript({ text: "시각은 5分이라고 적습니다.", message: "한자로 시각을 적는 법 알려 줘" })).toBe("시각은 5分이라고 적습니다.");
});

test("긴 글은 섞인 줄만 보내고 나머지 줄은 그대로 둔다(2026-12-30 tx-lesson-cut)", async () => {
  const text = "# 부피와 질량\n\n  - 나무와 쇠를 両손에 들어 봅니다.\n- 까닭을 묻습니다.\n";
  let sent = "";
  const generate = async ({ messages }) => {
    sent = messages[0].content;
    return { text: "- 나무와 쇠를 양손에 들어 봅니다." };
  };
  expect(await fixStrayScript({ text, generate })).toBe(text.replace("両", "양"));
  expect(sent).not.toContain("까닭");
});
