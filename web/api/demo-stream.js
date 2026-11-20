// Streams da demonstração: redireciona /live/demo/demo/<id>.m3u8 (e as
// variantes de filme/série) para a URL pública correspondente. O canal Roku
// usa `direct_source` quando ela existe, então este redirecionamento é o
// caminho alternativo — útil para manter a playlist de demo funcionando
// mesmo que o provedor do vídeo seja trocado.

const {
  LIVE, MOVIES, EPISODES, SERIES, listUrl
} = require("./demo-catalog.js");

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

module.exports = function handler(req, res) {
  const q = req.query || {};
  const type = q.type || "live";
  let id = String(q.id || "");
  id = id.replace(/^\/+/, "");
  // tira a extensão: "12.m3u8" e "12.mp4" viram "12"
  const match = id.match(/^(\d+)/);
  const numeric = match ? match[1] : "";

  let url = null;

  if (type === "movie") {
    const found = MOVIES.find(function (m) { return m.id === numeric; });
    if (found) url = found.url;
  } else if (type === "series") {
    for (const seriesId of Object.keys(EPISODES)) {
      for (const ep of EPISODES[seriesId]) {
        if (seriesId + String(ep.season) + ep.number === numeric) url = ep.url;
      }
    }
  } else {
    const found = LIVE.find(function (m) { return m.id === numeric; });
    if (found) url = found.url;
  }

  if (!url) {
    res.writeHead(404, Object.assign({ "Content-Type": "application/json; charset=utf-8" }, HEADERS));
    res.end(JSON.stringify({
      error: "Conteudo de demonstracao nao encontrado",
      id: id,
      type: type,
      disponivel: LIVE.map(function (s) { return listUrl("live", s.id); })
    }));
    return;
  }

  res.writeHead(302, Object.assign({ Location: url }, HEADERS));
  res.end();
};
