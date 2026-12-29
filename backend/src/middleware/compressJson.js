import compression from "compression";

/**
 * API의 JSON 응답을 압축해 보낸다. 기록이 많은 목록은 몇 MB라 학교 인터넷에서 받는 데만 몇 초가 걸린다.
 * JSON만 압축한다: 실시간으로 흘려보내는 답(text/event-stream)은 압축하면 모였다가 한꺼번에 나가고,
 * 사진·파일은 이미 압축되어 있다.
 */
export const compressJson = compression({
  filter: (req, res) => {
    if (!/^application\/json\b/.test(String(res.getHeader("Content-Type") || ""))) return false;
    // 압축하면 Content-Length가 사라지므로, 사용량 통계(requestTracker)가 읽을 크기를 남긴다
    res.locals.bodyBytes = res.getHeader("Content-Length");
    return true;
  },
});
