// Catálogo de demonstração usado pelo endpoint Xtream (/player_api.php)
// servido pela Vercel. Só conteúdo público, livre e de teste: nenhum vídeo
// do catálogo é hospedado por nós — todos são URLs de terceiros conhecidas
// por serem usadas justamente para testes (streams Mux/Apple/Akamai e os
// clipes do test-videos.co.uk).
//
// Você pode ajustar este arquivo para incluir/excluir itens: o canal Roku
// lê o que a API devolve, nada é embutido no canal.

const SITE_ORIGIN = "https://noxplayer-web.vercel.app";
const ICON = SITE_ORIGIN + "/img/nox.png";

const LIVE = [
  { id: "1", name: "Teste Ao Vivo 24h", cat: "1", url: "https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8" },
  { id: "2", name: "Mux Test Stream", cat: "2", url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8" },
  { id: "3", name: "Apple BipBop 16:9", cat: "2", url: "https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_16x9/bipbop_16x9_variant.m3u8" },
  { id: "4", name: "Mux Test 001", cat: "2", url: "https://test-streams.mux.dev/test_001/stream.m3u8" }
];

const MOVIES = [
  { id: "11", name: "Big Buck Bunny", cat: "10", ext: "mp4", url: "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4" },
  { id: "12", name: "Sintel", cat: "10", ext: "mp4", url: "https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4" },
  { id: "13", name: "Jellyfish", cat: "10", ext: "mp4", url: "https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4" },
  { id: "14", name: "Big Buck Bunny HD", cat: "10", ext: "mp4", url: "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4" }
];

const SERIES = [
  { id: "21", name: "Serie de Demonstracao", cat: "20", cover: ICON, plot: "Uma serie de exemplo, com dois episodios curtos, para testar o canal." }
];

const EPISODES = {
  21: [
    { season: 1, number: 1, title: "Episodio 1", ext: "mp4", url: "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4" },
    { season: 1, number: 2, title: "Episodio 2", ext: "mp4", url: "https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4" },
    { season: 2, number: 1, title: "Episodio 1", ext: "mp4", url: "https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4" }
  ]
};

const LIVE_CATEGORIES = [
  { category_id: "1", category_name: "Demonstracao | Ao Vivo", parent_id: 0 },
  { category_id: "2", category_name: "Demonstracao | HLS", parent_id: 0 }
];
const VOD_CATEGORIES = [
  { category_id: "10", category_name: "Demonstracao | Filmes", parent_id: 0 }
];
const SERIES_CATEGORIES = [
  { category_id: "20", category_name: "Demonstracao | Series", parent_id: 0 }
];

function listUrl(kind, id) {
  return SITE_ORIGIN + "/" + kind + "/demo/demo/" + id;
}

module.exports = { LIVE, MOVIES, SERIES, EPISODES, LIVE_CATEGORIES, VOD_CATEGORIES, SERIES_CATEGORIES, ICON, listUrl };
