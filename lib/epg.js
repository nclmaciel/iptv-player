/**
 * Compatibilidade com o servidor Node.
 *
 * O parser canonico de XMLTV vive em `public/lib/epg.js`, dentro da pasta
 * publicada na Vercel e usado tambem pelo catalogo local do navegador.
 */
export * from '../public/lib/epg.js';
