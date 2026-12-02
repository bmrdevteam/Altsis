const http = require("http");

function proxyAppFile(req, res) {
  const parts = req.path.split("/");
  const academyId = parts[1];
  const token = parts[3];
  const file = parts[4] || "";
  const query = `academyId=${encodeURIComponent(academyId)}`;
  const upstream = file === "icon-512.png"
    ? `/api/alt-apps/run/${token}/icon-512.png?${query}`
    : file === "icon.png"
      ? `/api/alt-apps/run/${token}/icon.png?${query}`
      : `/api/alt-apps/run/${token}/manifest.webmanifest?${query}`;
  const proxy = http.request(
    {
      hostname: "127.0.0.1",
      port: process.env.ALTSIS_API_PORT || 8080,
      path: upstream,
      method: "GET",
      headers: { cookie: req.headers.cookie || "" },
    },
    (upstreamRes) => {
      res.statusCode = upstreamRes.statusCode || 502;
      if (upstreamRes.headers["content-type"]) {
        res.setHeader("Content-Type", upstreamRes.headers["content-type"]);
      }
      upstreamRes.pipe(res);
    }
  );
  proxy.on("error", () => {
    res.statusCode = 502;
    res.end();
  });
  proxy.end();
}

module.exports = function setupProxy(app) {
  app.use("/altsis-libs", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    next();
  });
  app.get(/^\/[^/]+\/apps\/[^/]+\/manifest\.webmanifest$/, proxyAppFile);
  app.get(/^\/[^/]+\/apps\/[^/]+\/icon\.png$/, proxyAppFile);
  app.get(/^\/[^/]+\/apps\/[^/]+\/icon-512\.png$/, proxyAppFile);
};
