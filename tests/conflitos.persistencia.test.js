// conflitos.json pode ter dezenas de MB: a lista fica em memória e o arquivo é gravado em segundo plano, uma vez por rajada.
const fs = require('fs');
const os = require('os');
const path = require('path');

const cwdOriginal = process.cwd();
let dir, conflitos;
const arquivo = () => path.join(dir, 'conflitos.json');
const lerArquivo = () => JSON.parse(fs.readFileSync(arquivo(), 'utf8'));

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conflitos-'));
  process.chdir(dir);
  conflitos = require('../src/client/infrastructure/persistence/conflitos');
});
afterAll(() => {
  process.chdir(cwdOriginal);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('vários conflitos seguidos viram uma gravação só, e a leitura não relê o arquivo', async () => {
  const gravar = jest.spyOn(fs.promises, 'writeFile');
  const ler = jest.spyOn(fs, 'readFileSync');
  for (let i = 1; i <= 50; i++) conflitos.salvarConflito({ tabela: 'MOVIMENTACOES', pkValor: String(i) });
  expect(conflitos.listarPendentes()).toHaveLength(50);
  expect(ler).not.toHaveBeenCalled();
  await conflitos.gravarAgora();
  expect(gravar).toHaveBeenCalledTimes(1);
  expect(lerArquivo()).toHaveLength(50);
  gravar.mockRestore();
  ler.mockRestore();
});

test('resolverConflitos marca vários de uma vez', async () => {
  conflitos.clearConflitos();
  const ids = conflitos.salvarLoteConflitos([
    { tabela: 'UNIDADES', pkValor: '1' }, { tabela: 'UNIDADES', pkValor: '2' }, { tabela: 'UNIDADES', pkValor: '3' },
  ]);
  expect(conflitos.resolverConflitos([ids[0], ids[2], 'inexistente'], 'sem_diferenca')).toBe(2);
  expect(conflitos.resolverConflitos([ids[0]], 'sem_diferenca')).toBe(0);
  expect(conflitos.listarPendentes().map(c => c.pkValor)).toEqual(['2']);

  await conflitos.gravarAgora();
  const salvo = lerArquivo().find(c => c.id === ids[0]);
  expect(salvo).toMatchObject({ resolvido: true, escolha: 'sem_diferenca' });
});

test('limpar conflitos grava o arquivo na hora (troca de empresa)', () => {
  conflitos.salvarConflito({ tabela: 'UNIDADES', pkValor: '9' });
  conflitos.clearConflitos();
  expect(lerArquivo()).toEqual([]);
});
