/**
 * 바꿀 곳 묶음을 한 턴 안에서 이어 받기. 맞은 묶음은 넣어 두고 어긋난 묶음만 다시 받는다.
 *
 * 전에는 하나만 어긋나도 아무것도 바꾸지 않고 모두 다시 쓰게 했다(2026-12-27 teacher17: 웹 앱 16묶음 가운데 1묶음,
 * 문서 9묶음 가운데 1묶음 때문에 전체를 한 번 더 썼다). 카드는 모든 묶음이 들어간 뒤에만 나온다.
 */
import { applyEdits, editProblemsText } from "./webApp.js";

export const keyOf = (one) => JSON.stringify([one?.find, one?.replace]);

/**
 * @param {string} text 지금 본문
 * @param {{ find: string, replace: string }[]} edits
 * @param {string[]} [done] 이 턴에 앞서 넣은 묶음(editPass가 돌려준 done). 모델이 전부 다시 넘겨도 두 번 넣지 않는다.
 * @returns {{ text: string, done: string[], problems: object[] }}
 */
export const editPass = (text, edits, done = []) => {
  const fresh = edits.map((edit, index) => ({ edit, index })).filter(({ edit }) => !done.includes(keyOf(edit)));
  const { html, problems } = applyEdits(text, fresh.map(({ edit }) => edit));
  const missed = new Set(problems.map((one) => one.index));
  return {
    text: html,
    done: [...done, ...fresh.filter((_, at) => !missed.has(at)).map(({ edit }) => keyOf(edit))],
    problems: problems.map((one) => ({ ...one, index: fresh[one.index].index, find: fresh[one.index].edit.find })),
  };
};

/** 어긋난 묶음만 다시 넘기라는 말. */
export const editMissText = (problems, total, where) =>
  [
    `바꿀 곳 ${total}묶음 가운데 ${problems.length}묶음을 적용하지 못했습니다.${total > problems.length ? " 나머지는 이미 넣어 두었습니다." : ""}`,
    editProblemsText(problems, where),
    `아직 카드를 내지 않았습니다. 적용하지 못한 묶음만 지금 ${where}에서 찾을 글을 글자 그대로 옮겨 다시 넘기세요.`,
  ].join("\n");
