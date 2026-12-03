import { parseAppPolicy, policyLabels, APP_LIB_LABELS } from "./appPolicy";

describe("app policy", () => {
  test("화면에 적힌 기능만 읽는다", () => {
    const policy = parseAppPolicy('<html data-libs="chart nope" data-permissions="geolocation" data-providers="weather">');
    expect(policy.libs).toEqual(["chart"]);
    expect(policy.permissions).toEqual(["geolocation"]);
    expect(policy.providers).toEqual(["weather"]);
    expect(policyLabels(policy.libs, APP_LIB_LABELS)).toEqual(["차트"]);
  });
});
