/**
 * Compatibilidade com o servidor Node.
 *
 * A implementacao canonica vive em `public/lib/util.js`, dentro da pasta
 * publicada na Vercel. Assim, navegador e servidor usam exatamente o mesmo
 * codigo de normalizacao e calculo de hash.
 */
export * from '../public/lib/util.js';
