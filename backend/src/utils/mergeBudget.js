/**
 * 한 번의 머지(mergeEngine.js)에서 쓸 수 있는 양. 표·반복·시간표가 함께 쓰고, 다 쓰면 그 자리에서 그리기를 멈춘다.
 * 다 그린 뒤에 자르면, 긴 틀에 행이 많을 때 자르기도 전에 서버가 멈춘다.
 */

/** 틀을 행마다 그리며 훑는 글자의 합. 나오는 글이 짧아도 틀이 길고 행이 많으면 오래 걸린다. */
const MAX_TEMPLATE_WORK = 50_000_000;

/** @param {number} output 나와도 되는 글자 수 */
export const createBudget = (output) => ({ output, work: MAX_TEMPLATE_WORK });

export const isSpent = (budget) => budget.output < 0 || budget.work < 0;

/** 틀 하나를 그린 값을 치르고, 그린 글을 그대로 돌려준다. */
export const spend = (budget, templateLength, rendered) => {
  budget.work -= templateLength;
  budget.output -= rendered.length;
  return rendered;
};
