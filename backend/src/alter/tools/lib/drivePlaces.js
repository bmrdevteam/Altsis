/**
 * 드라이브 도구(read_materials·manage_drive)가 함께 쓰는 자리 찾기: 말한 이름의 보드 드라이브·폴더·파일 하나.
 * 볼 수 있는지·바꿀 수 있는지는 services/drive/access.js만 정한다. 여기서는 이름을 id로 바꾸고, 하나로 정해지지 않으면 물을 말을 준다.
 */
import { idText, isId, MY_SPACE } from "../../../services/drive/access.js";
import { nameKeyOf } from "../../../services/drive/names.js";
import { readFolder, readItem, readSpaces, searchItems } from "../../../services/drive/read.js";
import { readText } from "../../../services/drive/text.js";
import { driveFeaturesOf } from "../../../services/drive/usable.js";

/** 드라이브를 읽는 다섯 함수. 측정은 가상 자료로 바꿔 넣는다(eval/live/worlds/materials.js). */
const READS = { readFolder, readItem, readSpaces, searchItems, readText };
const NAMES = 12;

export const driveOf = (ctx, academy = ctx.academy) => ({ academyId: ctx.academyId, user: ctx.user, features: driveFeaturesOf(academy), reads: ctx.deps?.driveReads || READS });
export const placeIds = (ctx) => ({ school: idText(ctx.school || ctx.season?.school), season: idText(ctx.season) });
export const placeText = (space, name, path = []) => [space === MY_SPACE ? "내 드라이브" : `보드 「${name}」`, ...path.map((step) => step.name)].join(" › ");

const squash = (name) => String(name || "").replace(/[\s「」]/g, "").toLowerCase();
const quoted = (list) => list.slice(0, NAMES).map((name) => `「${name}」`).join(", ");
/** 확장자를 뺀 이름. 말할 때는 대개 확장자를 빼고 부른다. */
const stemOf = (name) => name.replace(/\.[a-z0-9]{1,10}$/i, "");

/** 말한 이름(또는 id)의 보드 드라이브. 이름으로 여는 길이 없어 「새 폴더」가 있는 보드 드라이브를 두고 빈 내 드라이브만 보고 답했다(2026-12-29 평가 5-1N). */
export const findBoardDrive = async (drive, board, ctx) => {
  const { boards } = await drive.reads.readSpaces(drive, placeIds(ctx));
  const asked = squash(board);
  const exact = boards.filter(({ id, name }) => id === board || squash(name) === asked);
  const hits = exact.length ? exact : boards.filter(({ name }) => squash(name).includes(asked));
  if (hits.length === 1) return { space: hits[0] };
  const names = quoted((hits.length ? hits : boards).map(({ name }) => name));
  return { error: hits.length ? `「${board}」 이름의 보드가 여럿입니다: ${names}. 어느 보드인지 물으세요.` : `「${board}」 보드의 드라이브를 찾지 못했습니다. 볼 수 있는 보드: ${names || "없음"}.` };
};

const whereOf = (item) => placeText(item.space, item.spaceName, item.path);

/** 말한 이름이나 id의 파일·폴더 하나. 이름이 꼭 같은 것 → 확장자만 뺀 것 → 들어간 것 순으로 본다. @returns {{ item, space, path } | { error }} */
export const findDriveItem = async (drive, asked, ctx, space = null) => {
  if (isId(asked)) return drive.reads.readItem(drive, asked);
  const { items } = await drive.reads.searchItems(drive, { q: asked, ...placeIds(ctx) });
  const here = space ? items.filter((item) => item.space === space.id) : items;
  const key = nameKeyOf(asked);
  const by = (same) => here.filter((item) => same(nameKeyOf(item.name)));
  const hits = [by((name) => name === key), by((name) => stemOf(name) === key), by((name) => name.includes(key))].find((list) => list.length) || [];
  if (hits.length === 1) return drive.reads.readItem(drive, hits[0].id);
  if (!hits.length) return { error: `드라이브에 이름이 「${asked}」인 파일이나 폴더가 없습니다. read_materials로 찾아보고, 그래도 없으면 정확한 이름을 물으세요.` };
  return { error: `이름이 맞는 것이 ${hits.length}개입니다. 어느 것인지 물으세요: ${hits.slice(0, NAMES).map((item) => `「${item.name}」(${whereOf(item)})`).join(", ")}.` };
};

/**
 * 그 드라이브 안의 폴더. 「3월」이나 「2학기/3월」처럼 위 폴더부터 적은 이름을 읽는다.
 * 맨 아래 폴더만 없으면 새로 만들 이름(make)을 준다. 비우면 맨 위.
 * @returns {{ parent: string|null, path: {name: string}[], make?: string } | { error }}
 */
export const findDriveFolder = async (drive, space, asked, ctx) => {
  const steps = String(asked || "").split(/[/›]/).map((step) => step.trim()).filter(Boolean);
  if (!steps.length) return { parent: null, path: [] };
  if (steps.length === 1 && isId(steps[0])) {
    const { item, path } = await drive.reads.readItem(drive, steps[0]);
    return item.kind === "folder" && item.space === space.id ? { parent: item.id, path: [...path, item] } : { error: "그 드라이브의 폴더가 아닙니다. 폴더 이름으로 다시 부르세요." };
  }
  const keys = steps.map(nameKeyOf);
  const matches = async (upTo) => {
    const { items } = await drive.reads.searchItems(drive, { q: steps[upTo - 1], ...placeIds(ctx) });
    const under = keys.slice(0, upTo - 1);
    return items.filter((item) => item.kind === "folder" && item.space === space.id && nameKeyOf(item.name) === keys[upTo - 1])
      .filter((item) => under.every((key, i) => nameKeyOf(item.path.at(i - under.length)?.name) === key));
  };
  const hits = await matches(steps.length);
  if (hits.length > 1) return { error: `「${asked}」 폴더가 ${hits.length}개입니다. 어느 폴더인지 물으세요: ${hits.slice(0, NAMES).map(whereOf).join(", ")}.` };
  if (hits.length) return { parent: hits[0].id, path: [...hits[0].path, { name: hits[0].name }] };
  if (steps.length === 1) return { parent: null, path: [], make: steps[0] };
  const above = await matches(steps.length - 1);
  if (above.length !== 1) return { error: `「${steps.slice(0, -1).join("/")}」 폴더를 하나로 찾지 못했습니다. 위 폴더부터 만들거나(action folder) 폴더 이름을 물으세요.` };
  return { parent: above[0].id, path: [...above[0].path, { name: above[0].name }], make: steps.at(-1) };
};
