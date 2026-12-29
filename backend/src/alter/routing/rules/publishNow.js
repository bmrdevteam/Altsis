/**
 * 새 글·활동을 지금 공개로 올리라는 말인가(#787 #1757). 사용자 말의 뜻을 가르는 규칙이라 routing/rules에 둔다
 * (tools/defs/writePost.tool.js에서 옮김). 남은 일로 미룬 공개(#866)는 tools/lib/publishAsk.js가 따로 본다.
 */

/** 공개하라는 말. 「비공개」·「공개 전」·「공개는 나중」은 PUBLISH_NOT_RE가 막는다. */
const PUBLISH_ASK_RE = /(?<!비)공개(?:\s*(?:로|글로|해|하|돼|되|된|까지|상태))|(?:게시|발행)(?:\s*(?:해|하))|모두(?:가|에게)\s*보이게/;
const PUBLISH_NOT_RE = /(공개\s*(?:하지|말|전|는\s*나중|는\s*아직|안\s*해|않))|비공개/;

/** 말에 공개하라는 낱말이 있는가(따옴표 안 글까지 본다: 초안이 된 까닭을 알릴 때). */
export const mentionsPublish = (text) => PUBLISH_ASK_RE.test(String(text || ""));

/** 지금 공개로 올리라는 말인가(비공개·공개 전 말이 없을 때). */
export const saysPublishNow = (text) => mentionsPublish(text) && !PUBLISH_NOT_RE.test(String(text || ""));
