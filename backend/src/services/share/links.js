/**
 * 보드 문서와 드라이브 파일을 학교 밖에 보이는 공유 링크.
 *
 * 켜기: 대상을 바꿀 수 있는 교사·학교 관리자. 학교 관리자가 허락한 학교(School.shareEnabled)에서만 켜진다.
 * 열기: 주소를 아는 누구나. 여는 순간마다 대상의 지금 모습을 본다 — 비공개로 돌리거나, 지우거나, 휴지통에 넣거나,
 * 기한이 지나거나, 학교가 허락을 거두거나, 학원이 꺼지면 열리지 않는다.
 * 종류를 더할 때는 manage·show 둘을 가진 파일을 KINDS에 더한다.
 */
import crypto from "crypto";
import { driveFileUrl } from "../../_s3/driveFiles.js";
import { signUrl } from "../../_s3/fileBucket.js";
import { Academy, School } from "../../models/index.js";
import { ShareLink } from "../../models/ShareLink.js";
import { addDays, dayKey, startOfDayUtc } from "../../utils/schoolTime.js";
import { loadSchoolTimeZone } from "../academyTimeZone.js";
import { readPublicToken } from "../publicToken.js";
import { ShareError, missing } from "./errors.js";
import * as file from "./file.js";
import * as post from "./post.js";

const KINDS = Object.freeze({ post, file });
/** 기한을 고르지 않고 켰을 때 */
export const DEFAULT_DAYS = 30;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

const academyOf = (academyId) => Academy.findOne({ academyId });

/** 대상을 열고, 그 학교가 외부 공유를 허락했는지 본다. */
const openTarget = async (ctx, kind, id, input) => {
  if (!Object.hasOwn(KINDS, kind)) throw missing();
  const target = await KINDS[kind].manage({ ...ctx, academy: await academyOf(ctx.academyId) }, id, input);
  const school = await School(ctx.academyId).findById(target.school).select("shareEnabled").lean();
  if (school?.shareEnabled !== true) throw new ShareError(403, "shareOffAtSchool");
  return target;
};

/** 화면이 받는 링크. until은 열리는 마지막 날(학교 시간대). */
const viewLink = (academyId, link, target, zone) => ({
  link: link && {
    path: `${academyId}/${link.secret}`,
    until: link.expiresAt ? dayKey(new Date(link.expiresAt.getTime() - 1), zone) : null,
    download: link.download,
  },
  needsDownload: target.needsDownload,
});

/** 고른 날의 끝까지 열린다. */
const expiryOf = (until, zone) => {
  if (until === null) return null;
  const end = DAY_KEY.test(until) ? startOfDayUtc(addDays(until, 1), zone) : null;
  if (!end || end <= new Date()) throw new ShareError(400, "shareBadUntil");
  return end;
};

export const readShare = async (ctx, kind, id, input) => {
  const target = await openTarget(ctx, kind, id, input);
  const [link, zone] = await Promise.all([ShareLink(ctx.academyId).findOne({ kind, target: id }).lean(), loadSchoolTimeZone(ctx.academyId)]);
  return viewLink(ctx.academyId, link, target, zone);
};

/**
 * 링크를 켜거나 고친다. 이미 켜져 있으면 주소는 그대로다.
 * @param {{ until?: string|null, download?: boolean, school?: string }} input until은 YYYY-MM-DD, null이면 기한 없음
 */
export const saveShare = async (ctx, kind, id, input) => {
  const target = await openTarget(ctx, kind, id, input);
  if (input.download === false && target.needsDownload) throw new ShareError(409, "shareNeedsDownload");
  const zone = await loadSchoolTimeZone(ctx.academyId);
  const set = {
    ...(input.until !== undefined ? { expiresAt: expiryOf(input.until, zone) } : {}),
    ...(typeof input.download === "boolean" ? { download: input.download } : {}),
  };
  const first = {
    school: target.school,
    secret: crypto.randomBytes(32).toString("hex"),
    createdBy: ctx.user._id,
    ...("expiresAt" in set ? {} : { expiresAt: expiryOf(addDays(dayKey(new Date(), zone), DEFAULT_DAYS), zone) }),
    ...("download" in set ? {} : { download: true }),
  };
  const link = await ShareLink(ctx.academyId)
    .findOneAndUpdate({ kind, target: id }, { ...(Object.keys(set).length ? { $set: set } : {}), $setOnInsert: first }, { upsert: true, new: true })
    .lean();
  return viewLink(ctx.academyId, link, target, zone);
};

export const closeShare = async (ctx, kind, id, input) => {
  const target = await openTarget(ctx, kind, id, input);
  await ShareLink(ctx.academyId).deleteOne({ kind, target: id });
  return viewLink(ctx.academyId, null, target);
};

/** 주소가 가리키는 것. 열 수 없으면 까닭을 가르지 않고 404다. */
const openShared = async (academyId, secret) => {
  const parts = await readPublicToken(`${academyId}.${secret}`);
  if (!parts) throw missing();
  const link = await ShareLink(parts.academyId).findOne({ secret: parts.secret }).lean();
  if (!link || (link.expiresAt && link.expiresAt <= new Date())) throw missing();
  const school = await School(parts.academyId).findById(link.school).select("schoolName logo shareEnabled").lean();
  if (school?.shareEnabled !== true) throw missing();
  const shown = await KINDS[link.kind].show(parts.academyId, link.target, await academyOf(parts.academyId));
  if (!shown) throw missing();
  return { link, school, shown };
};

/** 밖에서 보는 화면이 받는 것. S3 키, 만든 사람, 놓인 자리는 싣지 않는다. */
export const viewShared = async (academyId, secret) => {
  const { link, school, shown } = await openShared(academyId, secret);
  const { title, mode, content, main, attachments } = shown;
  return {
    school: { name: school.schoolName, logo: school.logo || null },
    title,
    mode,
    download: link.download,
    ...(content === undefined ? {} : { content }),
    ...(main ? { size: main.size } : {}),
    ...(main?.streamed ? { viewUrl: driveFileUrl({ ...main, view: true }) } : {}),
    // 내려받기를 끄면 파일은 이름도 보이지 않는다. 바깥 주소는 남는다.
    attachments: attachments
      .map(({ name, size, url }, index) => ({ index, name, ...(url ? { url } : { size }) }))
      .filter((file) => file.url || link.download),
  };
};

/** 화면이 그릴 원본 파일의 키 */
export const sharedBodyKey = async (academyId, secret) => {
  const { shown } = await openShared(academyId, secret);
  if (!shown.main || !shown.mode || shown.main.streamed) throw missing();
  return shown.main.key;
};

/** 잠깐 쓰는 내려받기 주소. index가 없으면 문서·파일 자체다. */
export const sharedFileUrl = async (academyId, secret, index) => {
  const { link, shown } = await openShared(academyId, secret);
  const wanted = index === undefined ? shown.main : shown.attachments[Number(index)];
  if (!link.download || !wanted?.key) throw missing();
  return signUrl(wanted.key, wanted.name).preSignedUrl;
};
