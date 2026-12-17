/**
 * 새 글·활동을 지금 공개로 만들라는 말인가와, 초안이 된 까닭을 결과에 적는 말. write_post와 create_activity가 같이 쓴다
 * (writePost.tool.js에서 옮김: 파일 크기 상한).
 */
import { publishesLater } from "./afterSaveSteps.js";
import { mentionsPublish, saysPublishNow } from "../../routing/rules/publishNow.js";

/** 새 글을 지금 공개로 올리라고 했는가(#787). 모델이 publish를 넣어도 말에 없으면 초안. 남은 일로 적은 공개(#866)는 아님. */
export const asksToPublishNew = (request, ctx) => {
  return saysPublishNow(request) && !publishesLater(ctx);
};

/**
 * 모델은 공개로 넣었는데 사용자 말이 지금 공개하라고 하지 않아 초안 카드가 되면, 그 까닭을 결과에 적어 답이 카드와 어긋나지 않게 한다
 * (#1757 50R: 본문 따옴표 안 「공개로 올려 줘」 → 카드는 비공개 초안인데 답은 「공개 상태로 쓰는 카드」).
 */
export const draftInsteadNote = (modelAsked, publish, request) => {
  if (modelAsked !== true || publish) return "";
  const quoted = mentionsPublish(request) ? " 따옴표 안의 「공개」 말은 본문 글로 보았고, 지금 공개하려면 따옴표 밖에서 공개로 올려 달라고 다시 말하면 된다고 알리세요." : "";
  return ` 사용자 말이 지금 공개하라고 하지 않아 비공개 초안 카드입니다. 답에서 공개한다고 말하지 마세요.${quoted}`;
};

/** 모델에게만 줄 말(followUp)을 잇는다. 없으면 빈 객체. */
export const withFollowUp = (...notes) => {
  const text = notes.map((note) => String(note || "").trim()).filter(Boolean).join(" ");
  return text ? { followUp: text } : {};
};
