/**
 * Ajudante dos testes que sobem o servidor de verdade.
 *
 * As portas eram FIXAS (4396, 4397, 4399): rodar dois arquivos de teste ao
 * mesmo tempo — ou ter qualquer outro programa na maquina ocupando uma delas —
 * fazia o `listen` falhar com EADDRINUSE e o teste quebrava sem motivo. Agora
 * cada teste pede uma porta livre ao sistema operacional.
 */
import net from 'node:net';

/**
 * Devolve uma porta livre nesta maquina.
 *
 * Abre um server na porta 0 (o SO escolhe uma livre), le a porta que ele
 * atribuiu e fecha. A janela entre o fechamento e o uso e' minuscula — e mesmo
 * que outro processo a tome, o teste falha com uma mensagem clara em vez de
 * wayra o que aconteceu.
 *
 * @returns {Promise<number>}
 */
export function portaLivre() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const porta = srv.address().port;
      srv.close(() => resolve(porta));
    });
  });
}