import { useEffect, useState } from "react";

/** 테마가 바뀔 때마다 달라지는 값. 캔버스에 그리는 시트가 새 색을 읽게 한다. */
const useThemeStamp = () => {
  const [stamp, setStamp] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setStamp((n) => n + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme", "data-style", "class"] });
    return () => observer.disconnect();
  }, []);
  return stamp;
};

export default useThemeStamp;
