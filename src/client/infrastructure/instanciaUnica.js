const http = require('http');

// Resposta de GET /instancia na web UI — identifica outro Sincronizador nesta máquina.
const IDENTIFICACAO = 'sincronizador-client';

// Quem está na porta da web UI: 'livre' | 'sincronizador' | 'outro' | 'sem_resposta'.
// 'sem_resposta' = porta presa mas ninguém responde a tempo (ex.: Sincronizador ocupado gravando conflitos).
function quemEstaNaPorta(porta, timeoutMs = 5000) {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port: porta, path: '/instancia', timeout: timeoutMs }, res => {
      let corpo = '';
      res.setEncoding('utf8');
      res.on('data', c => { corpo += c; });
      res.on('end', () => {
        try { if (JSON.parse(corpo)?.app === IDENTIFICACAO) return resolve('sincronizador'); } catch { /* não é JSON */ }
        // Versão antiga (sem /instancia) manda para o login da própria web UI.
        resolve(res.statusCode === 302 && res.headers.location === '/login' ? 'sincronizador' : 'outro');
      });
    });
    req.on('timeout', () => { req.destroy(); resolve('sem_resposta'); });
    req.on('error', e => resolve(e.code === 'ECONNREFUSED' ? 'livre' : 'outro'));
  });
}

// Porta presa por algo que pode ser outro Sincronizador: espera ele sair.
const talvezSincronizador = o => o === 'sincronizador' || o === 'sem_resposta';

// Espera até esperaMs a porta deixar de ter outro Sincronizador (troca de versão, reinício pela bandeja).
async function aguardarSemOutraInstancia(porta, { esperaMs = 5000, intervaloMs = 1000, timeoutMs } = {}) {
  const limite = Date.now() + esperaMs;
  let ocupante = await quemEstaNaPorta(porta, timeoutMs);
  while (talvezSincronizador(ocupante) && Date.now() < limite) {
    await new Promise(r => setTimeout(r, intervaloMs));
    ocupante = await quemEstaNaPorta(porta, timeoutMs);
  }
  return ocupante;
}

module.exports = { IDENTIFICACAO, quemEstaNaPorta, aguardarSemOutraInstancia, talvezSincronizador };
