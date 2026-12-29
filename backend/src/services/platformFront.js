/**
 * Altsis의 첫 페이지(home)와 도입(start)에 보일 홈페이지. 소유자가 켜 둔 홈페이지의 짧은 주소로 고르고, 고르지 않으면 앱에 든 것이 보인다.
 *
 * 고른 뒤에 홈페이지를 끄거나 비공개로 돌리면 고르지 않은 것과 같다 — 첫 페이지가 빈 화면이 되지 않는다.
 * 여는 규칙(켠 링크, 공개한 글, 열린 학원)은 services/postPublicLink.js 하나다.
 */
import { sentence } from "../messages/sentences.js";
import { PlatformSetting, PLATFORM_SETTING_KEY } from "../models/PlatformSetting.js";
import { resolveAddress } from "./postPublicLink.js";

export const FRONT_SLOTS = ["home", "start"];

/** 「https://altsis.org/sites/bmr/about」도 「bmr/about」도 받는다. 읽지 못하면 null */
export const readSiteAddress = (text) => {
  const match = /(?:^|\/sites\/)([\w-]+)(?:\/([\w-]+))?\/?$/.exec(String(text || "").trim().split(/[?#]/)[0]);
  return match ? { academyId: match[1], name: match[2] || "" } : null;
};

const addressText = (site) => (site ? [site.academyId, site.name].filter(Boolean).join("/") : "");

const readFront = async () => (await PlatformSetting.findOne({ key: PLATFORM_SETTING_KEY }).select("front").lean())?.front || {};

/** 소유자 화면이 보는 모습: 자리마다 고른 주소와, 지금 열리는지 */
export const frontView = async () => {
  const front = await readFront();
  const rows = await Promise.all(
    FRONT_SLOTS.map(async (slot) => {
      const site = front[slot];
      const open = site ? !(await resolveAddress(site.academyId, site.name)).error : false;
      return [slot, { address: addressText(site), open }];
    })
  );
  return Object.fromEntries(rows);
};

/** 자리에 홈페이지를 고른다. 주소가 비면 앱에 든 것으로 되돌린다. 열리지 않는 주소는 받지 않는다. */
export const chooseFrontSite = async (slot, address) => {
  if (!FRONT_SLOTS.includes(slot)) return { error: { status: 404, ...sentence("frontSlotUnknown") } };
  const key = { key: PLATFORM_SETTING_KEY };
  if (!String(address || "").trim()) {
    await PlatformSetting.updateOne(key, { $unset: { [`front.${slot}`]: 1 } });
    return { view: await frontView() };
  }
  const site = readSiteAddress(address);
  if (!site || (await resolveAddress(site.academyId, site.name)).error) return { error: { status: 400, ...sentence("frontSiteClosed") } };
  await PlatformSetting.updateOne(key, { $set: { [`front.${slot}`]: site }, $setOnInsert: key }, { upsert: true });
  return { view: await frontView() };
};

/** 그 자리에 보일 홈페이지의 원본 파일. 고르지 않았거나 닫혔으면 null */
export const resolveFrontSite = async (slot) => {
  const site = FRONT_SLOTS.includes(slot) ? (await readFront())[slot] : null;
  return site ? (await resolveAddress(site.academyId, site.name)).source || null : null;
};
