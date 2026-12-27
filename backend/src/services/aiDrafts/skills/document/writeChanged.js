/**
 * 답이 지금 문서를 그대로 옮긴 것이면 한 번 다시 쓰게 한다(2026-12-27).
 *
 * 왜: 제목만 새 주제로 적어 둔 문서에 「환경 생태 수업 계획안으로 만들어 주세요」라고 하면, 값싼 모델은 제목을 보고 다 고친 문서로
 * 읽어 본문을 그대로 돌려줬다. 지시문으로 일러 줘도 같았다. 바뀐 것이 없다는 것은 코드가 볼 수 있으니 코드가 보고 한 번만 되묻는다.
 */
import { isUntouched } from "../../../docDesign/untouched.js";
import { mergeTokenUsage } from "../../kernel/generation.js";

const CONTENT = /<<<CONTENT>>>([\s\S]*?)(?:<<<END>>>|$)/;

const AGAIN = `방금 답은 현재 문서의 글을 그대로 옮긴 것이라 바뀐 것이 없습니다. 교사 요청을 본문에 반영해 문서 전체를 다시 쓰세요.
- 다른 주제의 문서를 부탁한 것이면 짜임만 따르고, 글은 줄마다 새 주제로 새로 씁니다. 제목이 이미 새 주제여도 본문을 새로 씁니다.
- 고칠 것이 정말 없는 요청일 때만 같은 글을 다시 적습니다.
출력 형식은 앞과 같습니다.`;

/**
 * @param {(args: object) => Promise<{ text: string, tokenUsage: object }>} run 모델을 부르는 함수
 * @param {object} args run에 줄 인자(messages 포함)
 * @param {string} before AI에 보인 지금 문서. 비었으면 견주지 않는다
 */
export const writeChanged = async (run, args, before) => {
  const first = await run(args);
  const written = CONTENT.exec(String(first.text || ""))?.[1];
  if (!written || !isUntouched(before, written)) return first;
  const messages = [...args.messages, { role: "assistant", content: first.text }, { role: "user", content: AGAIN }];
  const second = await run({ ...args, messages });
  return { ...second, tokenUsage: mergeTokenUsage(first.tokenUsage, second.tokenUsage) };
};
