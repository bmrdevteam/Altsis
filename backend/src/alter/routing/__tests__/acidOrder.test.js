import { withAcidOrder } from "../rules/acidOrder.js";

test("옳은 방법을 금지하는 문장을 바로잡는다", () => {
  expect(withAcidOrder("황산 희석\n2. 진한 황산 10mL를 물에 조금씩 붓습니다. 물에 진한 황산을 붓지 않습니다.")).toBe(
    "황산 희석\n2. 진한 황산 10mL를 물에 조금씩 붓습니다. 진한 황산에 물을 붓지 않습니다."
  );
  expect(withAcidOrder("황산을 물에 부으면 열이 나고 튈 수 있으니 이 순서를 지킵니다.", "묽은 황산 만들기")).toBe("황산에 물을 부으면 열이 나고 튈 수 있으니 이 순서를 지킵니다.");
});

test("맞는 문장과 묽히는 글이 아닌 것은 그대로 둔다", () => {
  for (const right of ["희석: 진한 황산에 물을 붓지 않습니다.", "희석할 때 황산을 물에 천천히 부으면 됩니다.", "희석: 흐르는 물에 산을 붓지 마세요.", "물에 황산을 넣지 않고 관찰합니다."]) expect(withAcidOrder(right)).toBe(right);
});
