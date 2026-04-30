const http = require("http");
const { handleApi } = require("./src/backend/api");
const { serveStatic } = require("./src/backend/static");

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);
  return serveStatic(req, res, url);
});

server.listen(3000, () => {
  console.log("Server running at http://localhost:3000");
});