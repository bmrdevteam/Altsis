/**
 * 저장소의 기본 템플릿 파일을 읽는다(#2804): 지금의 것(`backend/seed/templates/`)과 지난 것의 기록(`backend/seed/past-templates.json`).
 * 넣고 바꾸고 빼는 일은 services/templateDefaults.js가 한다.
 */
import { promises as fs } from "fs";
import { join } from "path";
import { logger } from "../log/logger.js";

/** 서버는 backend/에서 뜬다(Dockerfile의 WORKDIR, 시험도 같다 — alter/eval/loadScenarios.js와 같은 방식). */
export const TEMPLATE_SEED_DIR = join(process.cwd(), "seed/templates");
/** 한 번이라도 저장소에 있던 기본 템플릿의 이름과 지문. 스크립트가 쓴다(scripts/lib/templateSeeds/past.js) */
const PAST_TEMPLATES_PATH = join(process.cwd(), "seed/past-templates.json");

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

/** @returns {Promise<{ kind: string, locale: string, title: string, prints: string[] }[]>} */
export const loadPastTemplates = async () => JSON.parse(await fs.readFile(PAST_TEMPLATES_PATH, "utf8"));
