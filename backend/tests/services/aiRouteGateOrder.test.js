import { router } from "../../src/routes/ai.js";
import { requireAcademyAlter } from "../../src/middleware/alter.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다. 이 테스트는
// 라우터의 등록 순서만 보므로 빈 구현으로 대신한다.
jest.mock("p-queue", () => ({
  __esModule: true,
  default: class PQueue {
    on() {
      return this;
    }
    add(task) {
      return Promise.resolve().then(task);
    }
  },
}));

// 라우터에 등록된 순서를 본다. 게이트(requireAcademyAlter)는 로그인한 사람의 학원이
// Alter를 켰는지 보므로, 그보다 뒤에 있는 경로는 Alter를 끈 학원과 소유자(자기 학원이
// 따로 없다)에게 403이 된다.
const layers = router.stack;
const gateAt = layers.findIndex((layer) => !layer.route && layer.handle === requireAcademyAlter);
const routeAt = (method, path) =>
  layers.findIndex((layer) => layer.route?.path === path && layer.route.methods[method] === true);

describe("AI router gate order", () => {
  test("the academy gate is registered once", () => {
    expect(gateAt).toBeGreaterThan(0);
    expect(
      layers.filter((layer) => !layer.route && layer.handle === requireAcademyAlter)
    ).toHaveLength(1);
  });

  test("the audit log and connection cleanup stay reachable when Alter is off", () => {
    for (const [method, path] of [
      ["get", "/alter/audits"],
      ["get", "/alter/connections"],
      ["delete", "/alter/connections/google"],
      ["delete", "/alter/connections/google-drive"],
      ["post", "/test"],
      ["post", "/models"],
    ]) {
      const at = routeAt(method, path);
      expect([path, at >= 0]).toEqual([path, true]);
      expect([path, at < gateAt]).toEqual([path, true]);
    }
  });

  test("turns and the settings that feed them stay behind the gate", () => {
    for (const [method, path] of [
      ["post", "/alter"],
      ["get", "/alter/conversations"],
      ["post", "/alter/answer-export"],
      ["get", "/alter/schedules"],
      ["post", "/alter/schedules"],
      ["get", "/alter/memories"],
      ["get", "/alter/access-tokens"],
      ["post", "/alter/connections/google/start"],
      ["get", "/library"],
      ["get", "/usage/me"],
    ]) {
      const at = routeAt(method, path);
      expect([path, at > gateAt]).toEqual([path, true]);
    }
  });
});
