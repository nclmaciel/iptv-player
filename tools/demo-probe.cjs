// Sonda local da API de demonstração. Não é publicada no site: serve para
// testar os endpoints antes (ou em vez) de um deploy.
//
//   node tools/demo-probe.cjs
//
const api = require("../web/api/demo-api.js");
const stream = require("../web/api/demo-stream.js");
const catalog = require("../web/api/demo-catalog.js");

function call(handler, query) {
  const state = { code: null, location: null, body: "" };
  const res = {
    writeHead: function (code, headers) {
      state.code = code;
      if (headers) state.location = headers.Location || null;
    },
    end: function (body) { state.body += body || ""; }
  };
  handler({ query: query }, res);
  return state;
}

console.log("== autenticação ==");
console.log("demo/demo:", call(api, { username: "demo", password: "demo" }).body.slice(0, 80) + "...");
console.log("senha errada:", call(api, { username: "x", password: "y" }).body.slice(0, 80));

console.log("== listas ==");
for (const action of ["get_live_categories", "get_vod_categories", "get_series_categories", "get_live_streams", "get_vod_streams", "get_series"]) {
  const r = call(api, { username: "demo", password: "demo", action: action });
  console.log(action, "->", r.code, r.body.slice(0, 70));
}

console.log("== episódios ==");
const info = JSON.parse(call(api, { username: "demo", password: "demo", action: "get_series_info", series_id: "21" }).body);
const ids = [];
for (const season of Object.keys(info.episodes)) {
  for (const ep of info.episodes[season]) ids.push(ep.id);
}
console.log("ids:", ids.join(","));

console.log("== streams (redirecionamento) ==");
for (const s of catalog.LIVE) {
  const r = call(stream, { type: "live", id: s.id + ".m3u8" });
  console.log("live " + s.id, r.code, r.location);
}
for (const s of catalog.MOVIES) {
  const r = call(stream, { type: "movie", id: s.id + ".mp4" });
  console.log("movie " + s.id, r.code, r.location);
}
for (const id of ids) {
  const r = call(stream, { type: "series", id: id + ".mp4" });
  console.log("series " + id, r.code, r.location);
}