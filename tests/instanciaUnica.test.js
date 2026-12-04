// Detecção de outro Sincronizador na porta da web UI (duas instâncias sincronizariam o mesmo Firebird em dobro).
const http = require('http');
const { IDENTIFICACAO, quemEstaNaPorta, aguardarSemOutraInstancia } = require('../src/client/infrastructure/instanciaUnica');

const servidores = [];
function subir(handler) {
  return new Promise(resolve => {
    const s = http.createServer(handler).listen(0, '127.0.0.1', () => { servidores.push(s); resolve(s); });
  });
}
const porta = s => s.address().port;
const fechar = s => new Promise(r => s.close(r));

afterEach(async () => { await Promise.all(servidores.splice(0).filter(s => s.listening).map(fechar)); });

test('outro Sincronizador (responde /instancia) é reconhecido', async () => {
  const s = await subir((req, res) => res.end(JSON.stringify({ app: IDENTIFICACAO, pid: 1 })));
  expect(await quemEstaNaPorta(porta(s))).toBe('sincronizador');
});

test('Sincronizador de versão antiga (redireciona para /login) também é reconhecido', async () => {
  const s = await subir((req, res) => { res.writeHead(302, { Location: '/login' }); res.end(); });
  expect(await quemEstaNaPorta(porta(s))).toBe('sincronizador');
});

test('outro programa na porta não é confundido com o Sincronizador', async () => {
  const s = await subir((req, res) => { res.writeHead(404); res.end('nada aqui'); });
  expect(await quemEstaNaPorta(porta(s))).toBe('outro');
});

test('Sincronizador ocupado (não responde a tempo) conta como instância aberta', async () => {
  const s = await subir(() => { /* nunca responde, como o client gravando um conflitos.json enorme */ });
  expect(await quemEstaNaPorta(porta(s), 300)).toBe('sem_resposta');
  expect(await aguardarSemOutraInstancia(porta(s), { esperaMs: 500, intervaloMs: 100, timeoutMs: 200 })).toBe('sem_resposta');
  s.closeAllConnections();
});

test('porta livre', async () => {
  const s = await subir(() => {});
  const p = porta(s);
  await fechar(s);
  expect(await quemEstaNaPorta(p)).toBe('livre');
});

test('espera a instância antiga sair (troca de versão) e segue com a porta livre', async () => {
  const s = await subir((req, res) => res.end(JSON.stringify({ app: IDENTIFICACAO })));
  setTimeout(() => s.close(), 800);
  expect(await aguardarSemOutraInstancia(porta(s), { esperaMs: 5000, intervaloMs: 200 })).toBe('livre');
});

test('instância que continua aberta depois da espera é informada', async () => {
  const s = await subir((req, res) => res.end(JSON.stringify({ app: IDENTIFICACAO })));
  expect(await aguardarSemOutraInstancia(porta(s), { esperaMs: 600, intervaloMs: 200 })).toBe('sincronizador');
});
