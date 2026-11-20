'use strict';

/**
 * Estado do proxy local (Vercel Serverless Function).
 *
 * O front-end usa esta rota para saber que a rede de reserva esta no ar
 * (o Worker continua sendo a primeira opcao).
 */

const { corsHeaders } = require('./_proxy-core.js');

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders());
    return res.end();
  }
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...corsHeaders(),
  });
  return res.end(JSON.stringify({
    ok: true,
    service: 'nox-player-proxy',
    runtime: 'vercel-function',
  }));
};
