// API Xtream de demonstração (player_api.php), servida como Serverless
// Function na Vercel. O canal Roku monta as requisições a partir da URL
// colada; a playlist de demonstração é apenas:
//
//   https://noxplayer-web.vercel.app/get.php?username=demo&password=demo&type=m3u_plus
//
// Nenhum conteúdo é hospedado aqui: é um catálogo de testes.

const {
  LIVE, MOVIES, SERIES, EPISODES,
  LIVE_CATEGORIES, VOD_CATEGORIES, SERIES_CATEGORIES,
  ICON, listUrl
} = require("./demo-catalog.js");

const USERS = {
  demo: "demo",
  nox: "nox",
  teste: "teste"
};

const ALLOWED_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "GET,POST,OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

module.exports = function handler(req, res) {
  const q = req.query || {};
  const user = q.username;
  const pass = q.password;
  const action = q.action;

  if (user !== USERS[user] || pass !== USERS[pass]) {
    res.writeHead(401, ALLOWED_HEADERS);
    res.end(JSON.stringify({ user_info: { username: user || "", auth: 0, status: "Disabled", message: "Credenciais de demonstração inválidas" } }));
    return;
  }

  const now = Math.floor(Date.now() / 1000);
  const userInfo = {
    username: user,
    password: pass,
    auth: 1,
    status: "Active",
    exp_date: "20301231235959",
    is_trial: "0",
    active_cons: "0",
    created_at: "1700000000",
    max_connections: "2"
  };
  const serverInfo = {
    url: "noxplayer-web.vercel.app",
    port: "443",
    https_port: "443",
    server_protocol: "https",
    rtmp_port: "1935",
    timezone: "America/Sao_Paulo",
    timestamp_now: now,
    time_now: "2026-01-01 00:00:00"
  };

  let body;
  switch (action) {
    case "get_live_categories":
      body = LIVE_CATEGORIES;
      break;
    case "get_vod_categories":
      body = VOD_CATEGORIES;
      break;
    case "get_series_categories":
      body = SERIES_CATEGORIES;
      break;
    case "get_live_streams":
      body = LIVE.map(function (s) {
        return {
          num: Number(s.id),
          name: s.name,
          stream_type: "live",
          stream_id: Number(s.id),
          stream_icon: ICON,
          epg_channel_id: s.id,
          added: "1700000000",
          category_id: s.cat,
          custom_sid: "",
          tv_archive: 0,
          direct_source: s.url,
          tv_archive_duration: 0,
          container_extension: "m3u8",
          is_adult: "0"
        };
      });
      break;
    case "get_vod_streams":
      body = MOVIES.map(function (s) {
        return {
          num: Number(s.id),
          name: s.name,
          series_id: null,
          stream_id: Number(s.id),
          stream_icon: ICON,
          added: "1700000000",
          category_id: s.cat,
          container_extension: s.ext,
          custom_sid: "",
          direct_source: s.url,
          rating: "7.5",
          is_adult: "0"
        };
      });
      break;
    case "get_series":
      body = SERIES.map(function (s) {
        return {
          num: 1,
          series_id: Number(s.id),
          name: s.name,
          cover: s.cover,
          plot: s.plot,
          cast: "",
          director: "",
          genre: "Demonstracao",
          releaseDate: "2024-01-01",
          last_modified: "1700000000",
          rating: "7.5",
          rating_5based: 3.8,
          backdrop_path: "",
          youtube_trailer: "",
          episode_run_time: "1",
          category_id: s.cat
        };
      });
      break;
    case "get_vod_info": {
      const id = String(q.vod_id);
      const item = MOVIES.find(function (s) { return s.id === id; });
      if (!item) {
        res.writeHead(404, ALLOWED_HEADERS);
        res.end(JSON.stringify({}));
        return;
      }
      body = {
        info: {
          movie_image: ICON,
          tmdb_id: item.id,
          backdrop_path: "",
          plot: item.name + ": vídeo público de teste, usado apenas para demonstrar o player.",
          releasedate: "2024-01-01",
          duration: "0:10",
          genre: "Demonstracao",
          rating: "7.5"
        },
        movie_data: {
          stream_id: Number(item.id),
          name: item.name,
          container_extension: item.ext,
          direct_source: item.url
        }
      };
      break;
    }
    case "get_series_info": {
      const id = String(q.series_id);
      const s = SERIES.find(function (x) { return x.id === id; });
      if (!s) {
        res.writeHead(404, ALLOWED_HEADERS);
        res.end(JSON.stringify({}));
        return;
      }
      const groups = {};
      for (const ep of EPISODES[id] || []) {
        const key = String(ep.season);
        if (!groups[key]) groups[key] = [];
        groups[key].push({
          id: s.id + key + ep.number,
          episode_num: ep.number,
          title: ep.title,
          container_extension: ep.ext,
          season: ep.season,
          info: {
            duration_secs: 10,
            duration: "00:00:10",
            plot: "Episodio de demonstracao.",
            movie_image: ICON,
            rating: "7.5",
            releasedate: "2024-01-01"
          },
          custom_sid: "",
          added: "1700000000",
          direct_source: ep.url
        });
      }
      body = {
        info: {
          name: s.name,
          cover: s.cover,
          plot: s.plot,
          genre: "Demonstracao",
          releasedate: "2024-01-01",
          rating: "7.5",
          episode_run_time: "1"
        },
        episodes: groups
      };
      break;
    }
    default: {
      const isInfo = action === "get_vod_info" || action === "get_series_info";
      const base = { user_info: userInfo, server_info: serverInfo };
      if (isInfo) body = base;
      else body = Object.assign(base, { action: action || undefined });
    }
  }

  // `/get.php` e' a rota da playlist M3U (o player web baixa o arquivo e
  // indexa no navegador; o canal Roku usa a API). A resposta precisa ser o
  // M3U em texto — devolver JSON aqui faz o player recusar a playlist.
  const caminho = String(req.url || "").split("?")[0];
  if (caminho.endsWith("/get.php") || q.type === "m3u_plus" || q.type === "m3u") {
    res.writeHead(200, {
      "Content-Type": "audio/x-mpegurl; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    });
    res.end(m3uDemo());
    return;
  }

  res.writeHead(200, ALLOWED_HEADERS);
  res.end(JSON.stringify(body));
};

/**
 * Monta a playlist M3U da demonstracao a partir do catalogo.
 *
 * @returns {string} texto no formato M3U
 */
function m3uDemo() {
  const linhas = ["#EXTM3U"];
  for (const item of LIVE) {
    linhas.push(`#EXTINF:-1 tvg-id="${item.id}" tvg-name="${item.name}" tvg-logo="${ICON}" group-title="Demonstracao | Ao Vivo",${item.name}`);
    linhas.push(item.url);
  }
  for (const item of MOVIES) {
    linhas.push(`#EXTINF:-1 tvg-id="${item.id}" tvg-name="${item.name}" tvg-logo="${ICON}" group-title="Demonstracao | Filmes",${item.name}`);
    linhas.push(item.url);
  }
  for (const serie of SERIES) {
    const episodios = EPISODES[serie.id] || [];
    for (const ep of episodios) {
      const titulo = `${serie.name} S${String(ep.season).padStart(2, "0")}E${String(ep.number).padStart(2, "0")} - ${ep.title}`;
      linhas.push(`#EXTINF:-1 tvg-id="${serie.id}${ep.season}${ep.number}" tvg-name="${titulo}" tvg-logo="${serie.cover}" group-title="Demonstracao | Series",${titulo}`);
      linhas.push(ep.url);
    }
  }
  return `${linhas.join("\n")}\n`;
}
