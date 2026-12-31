/**
 * 측정 시험판의 시계를 정한 시각에서 시작하게 한다(node -r). 「오늘 18시 마감」 같은 문제는 재는 날에 따라 답이 달라져
 * 두 번의 측정을 견줄 수 없었다(2027-01-01, 24문제 가운데 셋). EVAL_CLOCK_SHIFT는 실제 시각과의 차이(밀리초)다.
 */
const shift = Number(process.env.EVAL_CLOCK_SHIFT || 0);
if (shift) {
  const Real = Date;
  const now = () => Real.now() + shift;
  globalThis.Date = new Proxy(Real, {
    construct: (target, args, self) => Reflect.construct(target, args.length ? args : [now()], self),
    apply: () => new Real(now()).toString(),
    get: (target, key) => (key === "now" ? now : Reflect.get(target, key)),
  });
}
