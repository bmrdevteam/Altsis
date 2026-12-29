/**
 * 주소를 받아 온 뒤 새 탭으로 연다. 주소를 기다린 다음에 window.open을 부르면 브라우저가 팝업으로 보고 막으므로,
 * 누른 순간 빈 탭을 먼저 열고 주소가 오면 그 탭을 옮긴다. 주소를 못 받으면 빈 탭을 닫고 오류를 다시 던진다.
 */
export const openInNewTab = async (
  loadUrl: () => Promise<string>,
): Promise<void> => {
  const tab = window.open("", "_blank");
  try {
    const url = await loadUrl();
    if (tab) tab.location.href = url;
    else window.open(url, "_blank");
  } catch (err) {
    tab?.close();
    throw err;
  }
};
