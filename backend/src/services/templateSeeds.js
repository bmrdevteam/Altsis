/**
 * 기본 템플릿(#2804): 저장소의 `backend/seed/templates/`에 둔 템플릿 파일을 「전체」 템플릿으로 넣는다.
 * 소유자가 화면의 「기본 템플릿」 단추로 부를 때만 돈다 — 서버가 뜰 때 스스로 넣지 않는다.
 *
 * 파일은 올리기와 같은 길을 거친다: 변환기의 받기 검사(templateConverter/templateFile.js) → 「없을 때만 넣기」(templates.js addTemplateIfNew).
 * 같은 이름·종류·언어의 「전체」 템플릿이 이미 있으면 건너뛴다(덮어쓰지 않는다). 그래서 몇 번을 눌러도 늘지 않고,
 * 소유자가 지운 기본 템플릿은 다시 누르면 돌아온다.
 * 건너뛴 것이 분류 칸이 생기기 전에 넣은 기본 템플릿 그대로면 분류를 채우고 설명의 옛 머리말을 뗀다(#2813, templates.js fillDefaultTemplate) —
 * 옛 기본 템플릿이 「기타」에 몰리지 않게. 소유자가 고쳤거나 따로 올린 것은 건드리지 않는다.
 * 파일 하나가 틀려도 나머지는 넣는다. 결과는 파일마다 한 줄이다.
 */
import { promises as fs } from "fs";
import { join } from "path";
import { logger } from "../log/logger.js";
import { GLOBAL_SCOPE } from "../constants/templates.js";
import { readTemplateFile } from "./templateConverter/templateFile.js";
import { DEFAULT_LOCALE } from "../utils/locale.js";
import { addTemplateIfNew, fillDefaultTemplate } from "./templates.js";

/** 서버는 backend/에서 뜬다(Dockerfile의 WORKDIR, 시험도 같다 — alter/eval/loadScenarios.js와 같은 방식). */
export const TEMPLATE_SEED_DIR = join(process.cwd(), "seed/templates");

/**
 * 저장소의 기본 템플릿 파일들을 이름 순으로 읽는다. JSON으로 읽지 못한 파일은 file이 null이다.
 * @param {string} [dir]
 * @returns {Promise<{ name: string, file: unknown }[]>}
 */
export const loadTemplateSeeds = async (dir = TEMPLATE_SEED_DIR) => {
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith(".json")).sort();
  return Promise.all(
    names.map(async (name) => {
      const text = await fs.readFile(join(dir, name), "utf8");
      try {
        return { name, file: JSON.parse(text) };
      } catch (err) {
        logger.error(`template seed ${name}: ${err.message}`);
        return { name, file: null };
      }
    })
  );
};

/**
 * 기본 템플릿을 「전체」로 넣는다. 부르는 쪽이 소유자인지 본다.
 * @param {object} owner 넣는 사람(소유자)
 * @param {{ dir?: string }} [options] 시험용
 * @returns {Promise<{ items: { file: string, kind?: string, title?: string, status: "done"|"skipped"|"failed" }[] }>}
 */
export const addDefaultTemplates = async (owner, { dir } = {}) => {
  const items = [];
  // 차례로 넣는다: 파일 수가 적고, 한꺼번에 넣다 같은 이름이 겹치는 일을 만들지 않는다.
  for (const { name, file } of await loadTemplateSeeds(dir)) {
    try {
      const read = readTemplateFile(file);
      const added = await addTemplateIfNew({ user: owner, ...read, scope: GLOBAL_SCOPE });
      if (added.exists) await fillDefaultTemplate({ ...read, locale: read.locale || DEFAULT_LOCALE });
      items.push({ file: name, kind: read.kind, title: read.title, status: added.template ? "done" : added.exists ? "skipped" : "failed" });
    } catch (err) {
      logger.error(`template seed ${name}: ${err.message}`);
      items.push({ file: name, status: "failed" });
    }
  }
  return { items };
};
