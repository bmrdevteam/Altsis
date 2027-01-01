/**
 * 앞에서 뒤로만 찾는 indexOf. 찾은 자리를 기억해, 같은 글자를 찾아 같은 곳을 다시 훑지 않는다.
 * 남이 쓴 긴 글에서 여는 표시마다 닫는 표시를 찾을 때 쓴다. 정규식으로 찾으면 닫히지 않은 표시마다 글 끝까지 훑어 서버가 멈춘다.
 * @param {string} text
 * @param {string} mark 찾을 글자
 * @returns {(from: number) => number} from부터 처음 나오는 자리, 없으면 text.length. from은 줄어들지 않아야 한다.
 */
export const forwardFinder = (text, mark) => {
  let found = -1;
  return (from) => {
    if (found < from && found < text.length) {
      const next = text.indexOf(mark, from);
      found = next < 0 ? text.length : next;
    }
    return found;
  };
};
