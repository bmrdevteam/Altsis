/**
 * 쓰는 중인 답에서 지금 내보내도 되는 글만 고른다. No domain imports.
 *
 * 답은 다 받은 뒤 추천 줄(<next>…</next>)과 넘김 표시를 떼고, 가려 보낸 연락처를 되돌리고, 민감한 값을 가린다. 쓰는 중에 받은 글을
 * 그대로 보내면 그 표시와 「[연락처1]」이 화면에 비쳤다가 사라진다. 그래서 낱말이 끝난 곳까지만, 같은 손질을 거쳐 내보내고,
 * 더 와 봐야 뜻이 정해지는 꼬리는 붙잡아 둔다. 마지막 글은 언제나 턴의 결과(done)이고, 이것은 그 전에 보이는 미리 보기다.
 */

/** 이 글자부터는 답이 아니다(추천 줄). 덜 온 「<ne」도 붙잡는다. */
const NEXT_RE = /<(?:n(?:e(?:x(?:t.*)?)?)?)?$|<\/?next>/is;
/** 끝에 걸린 숫자·가운뎃점 묶음: 주민등록번호처럼 띄어 쓴 번호는 두 낱말에 걸친다. */
const NUMBER_TAIL_RE = /\d[\d\s-]*$/;

/** raw에서 낱말이 끝난 곳까지, 답이 아닌 줄과 번호 꼬리를 뺀 글 */
export const settledText = (raw) => {
  const text = String(raw || "");
  const next = text.search(NEXT_RE);
  const body = next < 0 ? text : text.slice(0, next);
  const word = body.search(/\s\S*$/);
  return word < 0 ? "" : body.slice(0, word).replace(NUMBER_TAIL_RE, "").trimEnd();
};

/**
 * @param {{ send: (text: string) => void, clean?: (text: string) => string, stopAt?: string }} opts
 *   clean: 끝난 답과 같은 손질. stopAt: 이 표시가 오면 답 글이 아니므로 더 보내지 않는다.
 * @returns {{ push: (chunk: string) => void, sent: () => string }}
 */
export const createLiveText = ({ send, clean = (text) => text, stopAt = "" }) => {
  let raw = "";
  let sent = "";
  return {
    push: (chunk) => {
      raw += String(chunk || "");
      if (stopAt && raw.includes(stopAt)) return;
      const ready = clean(settledText(raw));
      // 손질이 이미 보낸 글을 바꾸면 이어 붙일 수 없다. 그 뒤로는 끝난 답을 기다린다.
      if (ready.length <= sent.length || !ready.startsWith(sent)) return;
      const more = ready.slice(sent.length);
      sent = ready;
      send(more);
    },
    sent: () => sent,
  };
};
