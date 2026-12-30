/**
 * 「문서」 단추로 보낸 말이 문서를 둘 이상 부탁했으면 나머지도 이어서 쓴다.
 *
 * 단추는 문서 스킬을 바로 불러 한 편만 썼고, 빠진 문서를 말하지도 않았다(2026-12-30 109묶음, 다섯 번 모두). 단추 없이 보낸 말은
 * alter/runners/chat/docDelegate.js가 편마다 나눈다. 여기서는 스킬이 첫 편을 쓰면서 적은 나머지 이름(more)만큼 더 부르니
 * 한 편짜리 부탁에는 호출이 늘지 않는다.
 */
import { isTextDoc, partNote, withEarlier } from "../alter/core/draftBundle.js";
import { mergeTokenUsage } from "../services/aiDrafts/kernel/generation.js";

const missed = (names) => `${names.map((name) => `「${name}」`).join(", ")}은(는) 이번에 쓰지 못했습니다. 이름을 말씀하시면 이어서 쓰겠습니다.`;

/** @param {(args: object) => Promise<object>} run runAlterSkill */
export const eachDocument = (run) => async (args) => {
  const written = await run(args);
  if (!written?.more) return written;
  const { more, ...first } = written;
  if (!more.length || !isTextDoc(first.draft)) return first;
  const names = [first.draft.title, ...more];
  const context = args.context || {};
  const rest = await Promise.all(
    more.map((name) => {
      const sourceText = [partNote({ name, others: names.filter((one) => one !== name) }, args.message), context.sourceText].filter(Boolean).join("\n\n");
      return run({ ...args, message: `${name} 써 줘.`, context: { ...context, sourceText } }).catch(() => null);
    })
  );
  const made = rest.filter((one) => isTextDoc(one?.draft));
  const lost = more.filter((_, i) => !isTextDoc(rest[i]?.draft));
  return {
    ...first,
    text: [first.text, ...made.map((one) => one.text), lost.length ? missed(lost) : ""].filter(Boolean).join("\n\n"),
    draft: [first, ...made].map((one) => one.draft).reduce(withEarlier),
    tokenUsage: rest.reduce((sum, one) => mergeTokenUsage(sum, one?.tokenUsage), first.tokenUsage),
  };
};
