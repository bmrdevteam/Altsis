/**
 * 하루 평가용 시계. DAYEVAL_NOW(ISO 시각)가 있을 때만 이 프로세스의 Date를 그 시각에서 흐르게 한다.
 *
 * 하루 평가의 가상 학교는 "오늘은 기준 월요일"을 전제로 일정·마감·메시지를 깐다. 그런데 백엔드는
 * 실제 시계를 써서, 토요일에 돌리면 "내일 5교시"가 일요일이 되고 이번 주 마감이 지난 일이 되어
 * 시나리오가 다른 질문이 된다(2026-12-12 토요일 실행: day-advise-swap 등).
 * 시드·백엔드·실행기를 같은 DAYEVAL_NOW로 띄우면 요일과 관계없이 같은 하루를 잰다.
 *
 *   DAYEVAL_NOW=2026-12-14T08:30:00+09:00 node --import ./scripts/lib/dayEvalClock.mjs src/index.js
 *
 * 이 컴퓨터의 평가용 백엔드에만 쓴다. DAYEVAL_NOW가 없으면 아무것도 바꾸지 않는다.
 */

const raw = process.env.DAYEVAL_NOW;
if (raw) {
  const target = Date.parse(raw);
  if (Number.isNaN(target)) {
    throw new Error(`dayEvalClock: DAYEVAL_NOW(${raw})를 시각으로 읽지 못했습니다.`);
  }
  const RealDate = Date;
  const offset = target - RealDate.now();
  // new 없이 부르는 Date()도 지금 시각 문자열을 돌려주어야 해서 class 대신 함수로 만든다.
  function ShiftedDate(...args) {
    if (!new.target) return new RealDate(RealDate.now() + offset).toString();
    return args.length ? new RealDate(...args) : new RealDate(RealDate.now() + offset);
  }
  ShiftedDate.prototype = RealDate.prototype;
  ShiftedDate.now = () => RealDate.now() + offset;
  ShiftedDate.parse = RealDate.parse;
  ShiftedDate.UTC = RealDate.UTC;
  // mongoose는 스키마의 type: Date를 함수 이름으로 알아본다.
  Object.defineProperty(ShiftedDate, "name", { value: "Date" });
  globalThis.Date = ShiftedDate;
}
