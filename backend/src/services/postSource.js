/**
 * 문서 말고 다른 모드(시트·발표·한글·홈페이지)로 만든 글의 원본 파일.
 *
 * 원본은 글의 첨부 파일 하나이고 `post.docSource`가 그 키를 가리킨다. `content`에는 원본에서 뽑은 글이 들어 있어
 * 검색·Alter·예전 화면은 그 글을 읽는다. 둘이 어긋나면 보이는 것과 여는 것이 달라지므로,
 * 저장할 때 글의 지문(textStamp)을 함께 적고 지문이 맞을 때만 원본을 원본으로 친다.
 */
import { createHash } from "crypto";
import { FIELD_INVALID } from "../messages/index.js";
import { sentence } from "../messages/sentences.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";

/** 모드마다 원본 파일의 확장자. 새 모드는 여기에 더한다. */
const SOURCE_FILES = Object.freeze({ sheet: /\.xlsx$/i, slides: /\.pptx$/i, hwp: /\.hwpx?$/i, site: /\.html?$/i });

const stampOf = (text) => createHash("sha256").update(String(text ?? "")).digest("hex").slice(0, 32);

/** 원본이 지금 글과 맞는 동안만 돌려준다. 원본을 모르는 길로 글이 바뀌었으면 바뀐 글이 최신이다. */
export const liveSourceOf = (post) => {
  const source = post?.docSource;
  if (!source?.key || !SOURCE_FILES[source.mode]) return null;
  if (source.textStamp !== stampOf(post.content)) return null;
  if (!(post.attachments || []).some((file) => file.key === source.key)) return null;
  return { mode: source.mode, key: source.key, textStamp: source.textStamp };
};

/**
 * 화면이 보낸 원본을 저장할 값으로.
 * @param {string} academyId
 * @param {{ docSource?: { mode: string, key: string }, attachments?: object[], content: string }} next 저장될 글의 모습
 * @returns {{ docSource?: object, error?: { status: number, message: string } }}
 */
export const readSource = (academyId, { docSource, attachments, content }) => {
  if (!docSource) return {};
  const file = (attachments || []).find((item) => item.key === docSource.key);
  const wanted = SOURCE_FILES[docSource.mode];
  if (!wanted || !file || !wanted.test(file.fileName || "") || !isAcademyFileKey(academyId, "posts", docSource.key)) {
    return { error: { status: 400, message: FIELD_INVALID("docSource") } };
  }
  return { docSource: { mode: docSource.mode, key: docSource.key, textStamp: stampOf(content) } };
};

/**
 * 고친 글(post에 이미 새 content·attachments가 들어 있다)에 원본을 맞춘다. 원본을 안 보낸 고치기가
 * 글이나 원본 파일을 바꾸려 하면 거절한다. `docSource: null`은 원본을 떼고 글로 남기겠다는 뜻이다.
 * @param {string} academyId
 * @param {object} post
 * @param {object} body 요청 본문
 * @param {object|null} before 고치기 전의 liveSourceOf(post)
 * @returns {{ status: number, message: string }|null} 거절할 때만
 */
export const applySource = (academyId, post, body, before) => {
  if (body.docSource) {
    const read = readSource(academyId, { docSource: body.docSource, attachments: post.attachments, content: post.content });
    if (read.error) return read.error;
    post.docSource = read.docSource;
    return null;
  }
  if (before && !("docSource" in body)) {
    return liveSourceOf(post) ? null : { status: 409, ...sentence("docHasSource") };
  }
  post.docSource = undefined;
  return null;
};

/** 글만으로는 고칠 수 없는 글이면 그 까닭 */
export const sourceRefusal = (post) => (liveSourceOf(post) ? sentence("docHasSource").message : null);

/** 복제한 글이 이어 받을 원본과 그 파일 */
export const copiedSource = (post) => {
  const docSource = liveSourceOf(post);
  return docSource ? { docSource, attachments: post.attachments.filter((file) => file.key === docSource.key) } : {};
};
