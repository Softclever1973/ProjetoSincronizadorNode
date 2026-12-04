const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

const emitter = new EventEmitter();

const ARQUIVO = path.join(process.cwd(), 'conflitos.json');

// Atraso da gravação: uma rajada de conflitos (carga inicial) vira uma gravação só.
const ATRASO_GRAVACAO_MS = 3000;

// Lista em memória: o arquivo pode ter dezenas de MB e relê-lo a cada página travava o client.
let _cache = null;
let _timer = null;
let _gravando = null;
let _sujo = false;

function lerTodos() {
  if (_cache) return _cache;
  try {
    _cache = fs.existsSync(ARQUIVO) ? JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')) : [];
  } catch {
    _cache = [];
  }
  return _cache;
}

function _gravarSincrono() {
  if (_timer) { clearTimeout(_timer); _timer = null; }
  if (!_sujo || !_cache) return;
  const tmp = ARQUIVO + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(_cache), 'utf8');
  fs.renameSync(tmp, ARQUIVO);
  _sujo = false;
}

// Grava em segundo plano; se outra gravação estiver em curso, reagenda.
async function gravarAgora() {
  if (_timer) { clearTimeout(_timer); _timer = null; }
  if (_gravando) { await _gravando; return gravarAgora(); }
  if (!_sujo || !_cache) return;
  _sujo = false;
  const tmp = ARQUIVO + '.tmp';
  _gravando = fs.promises.writeFile(tmp, JSON.stringify(_cache), 'utf8')
    .then(() => fs.promises.rename(tmp, ARQUIVO))
    .catch(e => { _sujo = true; console.error(`[Conflitos] falha ao gravar conflitos.json: ${e.message}`); })
    .finally(() => { _gravando = null; });
  await _gravando;
}

function salvar(lista) {
  _cache = lista;
  _sujo = true;
  if (!_timer) {
    _timer = setTimeout(() => { _timer = null; gravarAgora(); }, ATRASO_GRAVACAO_MS);
    _timer.unref?.();
  }
}

// Ao encerrar (atualização, troca de empresa, Ctrl+C), grava o que ainda estiver só na memória.
process.on('exit', () => { try { _gravarSincrono(); } catch { /* sem como avisar na saída */ } });

/**
 * Persiste um novo conflito detectado durante o envio ao servidor.
 */
function salvarConflito(conflito) {
  const lista = lerTodos();
  conflito.id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  conflito.resolvido = false;
  conflito.criadoEm = new Date().toISOString();
  lista.push(conflito);
  salvar(lista);
  emitter.emit('novo-conflito', conflito);
  return conflito.id;
}

/**
 * Atualiza um conflito não resolvido existente para (tabela + pkValor) em vez de duplicar.
 * Se não existir conflito pendente para esse par, cria um novo normalmente.
 * Retorna o id do conflito (novo ou atualizado).
 */
function atualizarOuSalvarConflito(conflito) {
  const lista = lerTodos();
  const idx = lista.findIndex(
    c => !c.resolvido && c.tabela === conflito.tabela && c.pkValor === conflito.pkValor
  );

  if (idx !== -1) {
    // Atualiza o conflito pendente existente preservando id e criadoEm originais
    lista[idx] = {
      ...lista[idx],
      pk: conflito.pk,
      versaoLocal: conflito.versaoLocal,
      versaoServidor: conflito.versaoServidor,
      atualizadoEm: new Date().toISOString(),
    };
    salvar(lista);
    emitter.emit('novo-conflito', lista[idx]);
    return lista[idx].id;
  }

  // Nenhum conflito pendente existente — cria normalmente
  return salvarConflito(conflito);
}

/**
 * Retorna todos os conflitos ainda não resolvidos.
 */
function listarPendentes() {
  return lerTodos().filter(c => !c.resolvido);
}

/**
 * Marca um conflito como resolvido com a escolha feita.
 * escolha: 'local' | 'servidor' | 'mesclar'
 */
function resolverConflito(id, escolha) {
  const lista = lerTodos();
  const idx = lista.findIndex(c => c.id === id);
  if (idx === -1) throw new Error(`Conflito ${id} não encontrado`);
  lista[idx].resolvido = true;
  lista[idx].escolha = escolha;
  lista[idx].resolvidoEm = new Date().toISOString();
  salvar(lista);
  return lista[idx];
}

// Resolve vários conflitos lendo e gravando o arquivo uma vez só (ele pode ter dezenas de MB).
function resolverConflitos(ids, escolha) {
  const alvos = new Set(ids);
  if (alvos.size === 0) return 0;
  const lista = lerTodos();
  const agora = new Date().toISOString();
  let n = 0;
  for (const c of lista) {
    if (!alvos.has(c.id) || c.resolvido) continue;
    Object.assign(c, { resolvido: true, escolha, resolvidoEm: agora });
    n++;
  }
  if (n) salvar(lista);
  return n;
}

/**
 * Persiste múltiplos conflitos de uma vez, otimizando o I/O.
 */
function salvarLoteConflitos(lote) {
  const lista = lerTodos();
  const IDs = [];

  for (const c of lote) {
    c.id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    c.resolvido = false;
    c.criadoEm = new Date().toISOString();
    lista.push(c);
    IDs.push(c.id);
  }

  salvar(lista);
  return IDs;
}

/**
 * Apaga todos os conflitos (usada na troca de empresa para limpar dados da empresa anterior).
 */
function clearConflitos() {
  try { salvar([]); _gravarSincrono(); } catch { /* falha silenciosa */ }
}

module.exports = {
  salvarConflito,
  atualizarOuSalvarConflito,
  salvarLoteConflitos,
  listarPendentes,
  resolverConflito,
  resolverConflitos,
  lerTodos,
  clearConflitos,
  gravarAgora,
  emitter,
};
