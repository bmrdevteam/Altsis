/**
 * manage_course는 한 번 부를 때 한 칸(action)만 바꾼다. 같은 호출에 다른 칸 값도 오면 그 값은 저장하지 않았는데,
 * 카드는 「다른 수업 정보는 그대로」라고만 했다(#1968: 「시간을 수요일 4교시로, 정원을 15명으로」에 시간 카드만 나옴).
 * 빼지 않고 모델에게만 그 칸으로 한 번 더 부르라고 알린다(같은 턴의 호출은 한 확인 카드에 묶인다).
 * 모델이 다시 부르지 않으면 답 끝에 카드에 없는 것으로 밝힌다(agent/leftSteps.js withLeftOut, writeTurn.leftOut).
 */
const EDIT_ARGS = { time: "periods", limit: "limit", classroom: "classroom", rename: "title" };
const LABEL = { time: "수업 시간", limit: "수강정원", classroom: "강의실", rename: "수업 이름" };

const shown = (key, value) => {
  if (key === "limit") return Number(value) > 0 ? `${value}명` : "제한 없음";
  if (Array.isArray(value)) return value.join(", ");
  return String(value ?? "") || "없음";
};

/** 이 호출의 action 말고 값이 온 칸들. */
export const otherEdits = (data) =>
  !(data?.action in EDIT_ARGS) ? [] : Object.keys(EDIT_ARGS).filter((key) => key !== data?.action && data?.[EDIT_ARGS[key]] !== undefined && !(Array.isArray(data[EDIT_ARGS[key]]) && !data[EDIT_ARGS[key]].length));

/** 모델에게만 주는 다음 할 일(followUp). 카드에 없는 칸은 이번 턴 기록에 남겨 답이 밝히게 한다. */
export const otherEditsNote = (ctx, data, courseId) => {
  const others = otherEdits(data);
  if (!others.length) return "";
  const turn = ctx?.writeTurn;
  if (turn) {
    const left = turn.leftOut || [];
    others.forEach((key) => {
      const target = `${courseId}:${key}`;
      if (!left.some((one) => one.target === target)) left.push({ target, text: `${LABEL[key]} ${shown(key, data[EDIT_ARGS[key]])}` });
    });
    turn.leftOut = left;
  }
  const calls = others.map((key) => `action ${key}(${EDIT_ARGS[key]})`).join(", ");
  return ` 이 카드는 한 칸(${LABEL[data.action]})만 바꿉니다. 함께 준 ${others.map((key) => LABEL[key]).join("·")} 값은 담지 않았으니, 사용자가 바꾸라고 한 것이면 지금 manage_course를 칸마다 한 번 더 부르세요(${calls}). 같은 확인 카드에 함께 담깁니다.`;
};

/** 이번 턴 카드에 아직 없는 칸(모델이 다시 부르지 않음). */
export const leftOutEdits = (turn) => (turn?.leftOut || []).filter((one) => !(turn.items || []).some((item) => item?.target === one.target)).map((one) => one.text);
