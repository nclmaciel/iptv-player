/**
 * Qual temporada abrir quando o detalhe de uma serie e' exibido.
 *
 * Regra: se o usuario ja escolheu uma temporada nesta abertura, ela vale.
 * Senao, retoma a temporada do ultimo episodio assistido (`epTemporada`,
 * guardado no progresso). Se a serie nao tiver mais essa temporada - o
 * catalogo do provedor mudou -, cai na primeira da lista.
 *
 * @param {Array<{temporada: string|number}>} temporadas temporadas da API
 * @param {string|number} temporadaAtual escolha feita na pagina ('' se abriu agora)
 * @param {{epTemporada?: string|number}|null} salvo progresso guardado da serie
 * @returns {string|number|null} a temporada escolhida, ou null se nao ha temporadas
 */
export function seasonFromProgress(temporadas, temporadaAtual, salvo) {
  const lista = Array.isArray(temporadas) ? temporadas : [];
  if (!lista.length) return null;

  const existe = (valor) => lista.some((t) => String(t.temporada) === String(valor));

  // Escolha explicita do usuario sempre vence.
  if (temporadaAtual !== '' && temporadaAtual !== null && temporadaAtual !== undefined
      && existe(temporadaAtual)) {
    return temporadaAtual;
  }

  // Retomada: a temporada do ultimo episodio assistido.
  const guardada = salvo && salvo.epTemporada !== undefined && salvo.epTemporada !== null
    ? salvo.epTemporada
    : '';
  if (guardada !== '' && existe(guardada)) return guardada;

  return lista[0].temporada;
}
