/**
 * 루트 DB 모델 Template을 시험의 메모리 Mongo에 잇는다.
 * 루트 모델은 시험 환경에서 빈 객체라(models/Academy.js·PlatformSetting.js와 같다) 그대로는 저장소를 실행해 볼 수 없다.
 *
 *   jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
 *   beforeAll(async () => bindTemplateModel(await startEvalMongo()));
 */
const bound = { model: null };

const mockTemplateModule = () => {
  const actual = jest.requireActual("../../src/models/Template.js");
  const Template = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (!bound.model) throw new Error("bindTemplateModel(connection)을 먼저 부르세요.");
        const value = bound.model[key];
        return typeof value === "function" ? value.bind(bound.model) : value;
      },
    }
  );
  return { ...actual, Template };
};

/** @param {import("mongoose").Connection} connection */
const bindTemplateModel = (connection) => {
  const { templateSchema } = jest.requireActual("../../src/models/Template.js");
  bound.model = connection.models.Template || connection.model("Template", templateSchema);
  return bound.model;
};

module.exports = { mockTemplateModule, bindTemplateModel };
