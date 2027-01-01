/**
 * 앞에서 만든 문서를 두고 「영어로도 쉬운 말로 짧게 하나 줘」라고 한 말. 바탕이 앞 문서에 다 있는데 영어라는 까닭으로 에이전트가 맡아
 * 한 번에 19 Alt가 들었다(2027-01-01 비교 측정). 문서 스킬이 앞 문서를 바탕으로 한 편을 쓴다.
 */
import { requestLanguage, writtenIn } from "../../core/docContracts.js";
import { dataBlock } from "../../core/untrusted.js";

const SOURCE_CHARS = 12_000;

/** 한국어로 하면서 글은 영어로 달라는 말인가. 영어로 한 말과 묻는 말(「영어로 보내는 게 나을까?」)은 예전 길로 간다. */
export const wantsEnglish = (message) => requestLanguage(message) === "en" && !writtenIn(message, "en") && !message.trim().endsWith("?");

/** 문서 스킬에 넘길 이름과 바탕 */
export const englishPart = (doc, message) => {
  const sources = [doc, ...(doc.beside || [])].map((one) => `# ${one.title}\n${one.content}`).join("\n\n").slice(0, SOURCE_CHARS);
  return {
    name: `앞 문서 「${doc.title}」의 내용을 영어로`,
    note: `[교사가 한 말]
${message}

[이번에 쓸 문서]
앞에서 만든 아래 글을 바탕으로 교사가 말한 글 한 편을 영어로 씁니다. 제목과 본문을 모두 영어로 쓰고, 교사에게 할 말만 한국어로 씁니다. 글이 둘 이상이면 가장 자세한 글을 바탕으로 합니다.
날짜·요일·시각·장소·조건은 아래 글의 마지막 값 그대로이고, 거기 없는 사실·이름·연락처는 더하지 않습니다. 교사가 정한 길이와 쉬운 정도를 지킵니다. 학교 이름은 로마자로 적고, 「시험용」 같은 꾸밈말은 옮기지 않습니다.

${dataBlock("prior_document", sources)}`,
  };
};
