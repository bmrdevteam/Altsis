import { useEffect, useRef } from "react";

/**
 * 시험 화면을 벗어난 때와 돌아온 때를 알린다. 탭을 바꾸거나 휴대폰에서 다른 앱을 열면 화면이 가려지고(visibilitychange),
 * PC에서 다른 창을 누르면 화면은 보인 채 초점만 떠난다(blur). 둘 다 벗어난 것으로 본다.
 * 나간 것은 바로 알린다: 휴대폰은 가려진 화면의 일을 곧 멈춘다. 잠깐(1초 미만)인 것은 서버가 지운다.
 */
export default function useLeaveLog(enabled: boolean, report: (away: boolean) => void) {
  const reportRef = useRef(report);
  reportRef.current = report;
  useEffect(() => {
    if (!enabled) return;
    let away = true; // 새로고침하거나 앱 안에서 나갔다 온 것이면 열려 있는 기록을 닫는다
    const check = () => {
      const now = document.visibilityState === "hidden" || !document.hasFocus();
      if (now === away) return;
      away = now;
      reportRef.current(away);
    };
    // 글상자나 파일 창으로 초점이 옮겨 가는 순간에는 hasFocus가 잠깐 틀리므로 한 박자 뒤에 본다
    const soon = () => window.setTimeout(check, 50);
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("blur", soon);
    window.addEventListener("focus", soon);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("blur", soon);
      window.removeEventListener("focus", soon);
      if (!away) reportRef.current(true); // 시험 화면이 사라졌다(다른 메뉴로 감). 낸 뒤면 서버가 적지 않는다
    };
  }, [enabled]);
}
