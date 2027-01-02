/** 소개 페이지의 「템플릿」 API. 무엇을 보이는지는 services/templateCatalog.js가 정한다. */
import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { templateCatalog } from "../services/templateCatalog.js";
import { DEFAULT_LOCALE, isSupportedLocale } from "../utils/locale.js";

/**
 * @memberof APIs.TemplateAPI
 * @function RTemplateCatalog API
 * @description 저장소의 기본 템플릿을 갈래로 나누어 준다. 로그인하지 않아도 된다. 학교가 만든 템플릿은 담지 않는다.
 *
 * @param {"GET"} req.method
 * @param {"/templates/catalog"} req.url
 * @param {string} [req.query.locale] - 이 언어의 템플릿만. 모르는 언어면 한국어
 * @param {Object[]} res.chapters - { key, boards: string[], items: string[] }
 * @param {Object[]} res.templates - { key, _id?, kind, title, description, category?, locale, payload, inside? } _id는 「전체」에 들어 있을 때만
 */
export const catalog = async (req, res) => {
  try {
    const locale = isSupportedLocale(req.query.locale) ? req.query.locale : DEFAULT_LOCALE;
    return res.status(200).send(await templateCatalog(locale));
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
