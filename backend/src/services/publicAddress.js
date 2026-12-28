/**
 * 학교 밖에 보이는 짧은 주소. /sites/<academyId>/<name>은 그 이름의 링크, /sites/<academyId>는 대표 링크다.
 *
 * 주소는 켜 둔 공유 링크에 붙는다. 무엇을 여는 링크인지는 모르므로, 링크를 담은 모델을 받아 다른 종류의 링크도 같은 규칙을 쓸 수 있다.
 * 비밀 글자로 여는 긴 주소와 달리 이름은 짐작할 수 있다. 그래서 이름을 정한 링크만 짧은 주소로 열린다.
 */
import { FIELD_INVALID } from "../messages/index.js";
import { sentence } from "../messages/sentences.js";

/** 주소에 그대로 보이는 글자만. 한글은 복사하면 %로 바뀌어 길어진다. */
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/;
const DUPLICATE_KEY = 11000;

export const isAddressName = (name) => typeof name === "string" && NAME.test(name);

const wrong = (status, key) => ({ error: { status, ...sentence(key) } });

/**
 * 화면이 보낸 것을 고칠 값으로. 보내지 않은 것은 그대로 둔다. name이 빈 글자나 null이면 이름을 뗀다.
 * @param {{ name?: string|null, main?: boolean, searchable?: boolean }} body
 * @returns {{ set?: object, unset?: object, error?: { status: number, message: string } }}
 */
export const readAddressChange = (body = {}) => {
  const set = {};
  const unset = {};
  if (body.name !== undefined) {
    if (body.name === null || body.name === "") unset.name = 1;
    else if (isAddressName(body.name)) set.name = body.name;
    else return wrong(400, "addressNameInvalid");
  }
  for (const key of ["main", "searchable"]) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "boolean") return { error: { status: 400, message: FIELD_INVALID(key) } };
    if (body[key]) set[key] = true;
    else unset[key] = 1;
  }
  return { set, unset };
};

/**
 * 링크의 주소를 고친다. 이름이 겹치면 아무것도 바꾸지 않는다. 대표로 정하면 먼저 있던 대표는 대표에서 내려온다(링크와 이름은 남는다).
 * @param {import("mongoose").Model} Links 링크를 담은 모델
 * @param {import("mongoose").Types.ObjectId} linkId
 * @returns {Promise<{ link?: object|null, error?: { status: number, message: string } }>}
 */
export const changeAddress = async (Links, linkId, { set, unset }) => {
  const { main, ...own } = set;
  try {
    let link = await Links.findByIdAndUpdate(linkId, { $set: own, $unset: unset }, { new: true }).lean();
    if (main && link) {
      await Links.updateMany({ main: true, _id: { $ne: linkId } }, { $unset: { main: 1 } });
      link = await Links.findByIdAndUpdate(linkId, { $set: { main: true } }, { new: true }).lean();
    }
    return { link };
  } catch (err) {
    if (err.code === DUPLICATE_KEY) return wrong(409, "addressNameTaken");
    throw err;
  }
};

/** 짧은 주소로 찾는 링크. 이름이 없으면 대표 링크 */
export const findByAddress = async (Links, name) => {
  if (!name) return Links.findOne({ main: true }).lean();
  return isAddressName(name) ? Links.findOne({ name }).lean() : null;
};
