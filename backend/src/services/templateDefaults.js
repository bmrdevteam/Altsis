/**
 * 「전체」 템플릿을 저장소의 기본 템플릿과 맞춘다. 소유자가 「기본 템플릿」 창에서 고른 것만 한다 — 서버가 스스로 하지 않는다.
 *
 *  - 넣기(add): 저장소에 있고 「전체」에 없는 것
 *  - 바꾸기(update): 이름은 같은데 내용이 지금의 기본 템플릿과 다른 것. 자리와 사용 횟수는 그대로 두고 내용을 바꾸며 버전을 하나 올린다
 *  - 빼기(remove): 예전에 기본 템플릿이었으나 저장소에서 빠진 것
 *
 * 바꾸거나 빼면 되돌릴 수 없다. 그래서 넣은 뒤 아무도 고치지 않은 것(본문의 지문이 지난 기본 템플릿과 같은 것)만 `untouched`로 알리고,
 * 화면은 그것만 미리 골라 둔다. 같은 이름으로 사람이 만들었거나 고친 것은 소유자가 직접 골라야 바뀐다.
 * 고른 번호는 그때 다시 셈한 계획에 있는 것만 받는다 — 다른 템플릿은 이 길로 바뀌거나 지워지지 않는다.
 */
import { logger } from "../log/logger.js";
import { Template } from "../models/index.js";
import { GLOBAL_SCOPE, TEMPLATE_FORMAT_VERSION, templateCategoryOf } from "../constants/templates.js";
import { DEFAULT_LOCALE } from "../utils/locale.js";
import { readTemplateFile } from "./templateConverter/templateFile.js";
import { templateKey, templatePrint } from "./templatePrint.js";
import { loadPastTemplates, loadTemplateSeeds } from "./templateSeeds.js";
import { addTemplateIfNew, forViewer, revisionOf } from "./templates.js";

/** 저장소의 파일 하나를 읽는다. 읽지 못하면 failed */
export const readSeed = ({ name, file }) => {
  try {
    const read = readTemplateFile(file);
    return { name, ...read, locale: read.locale || DEFAULT_LOCALE };
  } catch (err) {
    logger.error(`template seed ${name}: ${err.message}`);
    return { name, failed: true };
  }
};

/** 저장소의 것과 「전체」에 든 것을 견준다. 아무것도 쓰지 않는다. */
const compare = async ({ dir, past } = {}) => {
  const seeds = (await loadTemplateSeeds(dir)).map(readSeed);
  const seedByKey = new Map(seeds.filter(({ failed }) => !failed).map((seed) => [templateKey(seed), seed]));
  const pastByKey = new Map((past ?? (await loadPastTemplates())).map((one) => [templateKey(one), one]));
  const names = [...seedByKey.values(), ...pastByKey.values()].map(({ title }) => title);
  const stored = await Template.find({ scope: GLOBAL_SCOPE, title: { $in: names } }).lean();

  const changes = [];
  const found = new Set();
  for (const template of stored) {
    const key = templateKey(template);
    const seed = seedByKey.get(key);
    const old = pastByKey.get(key);
    if (!seed && !old) continue;
    found.add(key);
    const print = templatePrint(template.payload);
    if (seed && print === templatePrint(seed.payload) && template.description === seed.description && template.category === templateCategoryOf(seed.kind, seed.category)) continue;
    changes.push({ action: seed ? "update" : "remove", template, seed, untouched: Boolean(old?.prints.includes(print)) || Boolean(seed && print === templatePrint(seed.payload)) });
  }
  return { seeds, changes, missing: seeds.filter((seed) => !seed.failed && !found.has(templateKey(seed))) };
};

/**
 * @param {object} owner 보는 사람(소유자)
 * @param {{ dir?: string, past?: object[] }} [options] 시험용
 * @returns {Promise<{ add: { kind: string, title: string }[], update: object[], remove: object[] }>} update·remove는 본문을 뺀 템플릿에 untouched를 더한 것
 */
export const planDefaultTemplates = async (owner, options) => {
  const { changes, missing } = await compare(options);
  const rowsOf = (action) =>
    changes
      .filter((change) => change.action === action)
      .map(({ template, untouched }) => {
        const { payload: _payload, __v, ...rest } = template;
        return { ...forViewer(owner, rest), untouched };
      });
  return { add: missing.map(({ kind, title }) => ({ kind, title })), update: rowsOf("update"), remove: rowsOf("remove") };
};

/** 내용을 지금의 기본 템플릿으로. 만든 사람은 「Altsis」가 된다(기본 템플릿은 소유자의 것이다). */
const replaceWithSeed = (owner, template, { payload, description, category, kind }) =>
  Template.updateOne(
    { _id: template._id, scope: GLOBAL_SCOPE },
    {
      $set: {
        payload,
        description,
        version: TEMPLATE_FORMAT_VERSION,
        revision: revisionOf(template) + 1,
        academyId: String(owner.academyId),
        createdBy: String(owner._id),
        createdByName: owner.userName || "",
        ...(templateCategoryOf(kind, category) ? { category } : {}),
      },
      $unset: { localPeople: "" },
    },
    { runValidators: true }
  );

/**
 * 없는 기본 템플릿을 넣고, 고른 것을 바꾸고 뺀다. 고르지 않으면 넣기만 한다. 하나가 틀려도 나머지는 한다.
 * @param {object} owner 넣는 사람(소유자)
 * @param {{ update?: string[], remove?: string[] }} [picks] 계획에 있던 템플릿의 번호
 * @param {{ dir?: string, past?: object[] }} [options] 시험용
 * @returns {Promise<{ items: { key: string, action: "add"|"update"|"remove", kind?: string, title?: string, status: "done"|"skipped"|"failed" }[] }>}
 */
export const applyDefaultTemplates = async (owner, picks = {}, options) => {
  const { seeds, changes, missing } = await compare(options);
  const items = seeds.filter(({ failed }) => failed).map(({ name }) => ({ key: name, action: "add", title: name, status: "failed" }));
  const run = async (row, work) => {
    try {
      items.push({ ...row, status: (await work()) ? "done" : "skipped" });
    } catch (err) {
      logger.error(`default template ${row.title}: ${err.message}`);
      items.push({ ...row, status: "failed" });
    }
  };
  // 차례로 한다: 수가 적고, 한꺼번에 넣다 같은 이름이 겹치는 일을 만들지 않는다.
  for (const { name, failed: _failed, ...seed } of missing) {
    await run({ key: name, action: "add", kind: seed.kind, title: seed.title }, async () => Boolean((await addTemplateIfNew({ user: owner, ...seed, scope: GLOBAL_SCOPE })).template));
  }
  for (const { action, template, seed } of changes) {
    const id = String(template._id);
    if (!(picks[action] || []).includes(id)) continue;
    await run({ key: id, action, kind: template.kind, title: template.title }, async () => {
      if (action === "update") return (await replaceWithSeed(owner, template, seed)).modifiedCount > 0;
      return (await Template.deleteOne({ _id: template._id, scope: GLOBAL_SCOPE })).deletedCount > 0;
    });
  }
  return { items };
};
