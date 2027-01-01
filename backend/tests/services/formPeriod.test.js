import mongoose from "mongoose";
import { settleFormPeriod } from "../../src/services/formPeriod.js";

const early = "2026-12-01T00:00:00.000Z";
const late = "2026-12-31T00:00:00.000Z";

describe("활동 기간", () => {
  test("시작이 마감과 같거나 늦으면 까닭과 함께 거절한다", () => {
    const refused = { code: "FORM_PERIOD_ORDER", message: "시작 시각이 마감 시각보다 앞서야 합니다." };
    expect(settleFormPeriod({ openAt: late, closeAt: early })).toEqual(refused);
    expect(settleFormPeriod({ openAt: late, closeAt: late })).toEqual(refused);
    // 저장된 쪽은 Date, 보낸 쪽은 글
    expect(settleFormPeriod({ openAt: new Date(late), closeAt: early })).toEqual(refused);
  });

  test("차례가 맞거나 한쪽이 비면 통과한다", () => {
    for (const settings of [undefined, {}, { openAt: late }, { closeAt: early }, { openAt: early, closeAt: late }]) {
      expect(settleFormPeriod(settings)).toBeNull();
    }
  });

  test("어긋난 채 저장된 활동도 한쪽을 비우면 저장되고 날짜가 지워진다", () => {
    const Form = mongoose.model("FormPeriodProbe", new mongoose.Schema({ settings: { openAt: Date, closeAt: Date } }));
    const form = Form.hydrate({ _id: new mongoose.Types.ObjectId(), settings: { openAt: new Date(late), closeAt: new Date(early) } });
    Object.assign(form.settings, { closeAt: null }); // controllers/altForms.js update와 같은 길
    expect(settleFormPeriod(form.settings)).toBeNull();
    expect(form.toObject().settings).toEqual({ openAt: new Date(late) });
  });
});
