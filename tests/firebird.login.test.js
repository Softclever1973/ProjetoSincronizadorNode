// Login do Firebird recusado por instantes ("user name and password are not defined") é repetido com espera crescente.
process.env.FIREBIRD_DATABASE = process.env.FIREBIRD_DATABASE || 'C:\\teste.fdb';
process.env.FIREBIRD_PASSWORD = process.env.FIREBIRD_PASSWORD || 'teste';

jest.mock('../src/client/infrastructure/firebird/firebird-attach', () => ({ attachComTimeout: jest.fn() }));
const { attachComTimeout } = require('../src/client/infrastructure/firebird/firebird-attach');
const { getConnection } = require('../src/client/infrastructure/firebird/db');

const recusa = () => new Error('Your user name and password are not defined. Ask your database administrator to set up a Firebird login');

beforeEach(() => { attachComTimeout.mockReset(); jest.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => console.log.mockRestore());

test('recusa passageira: tenta de novo e conecta', async () => {
  attachComTimeout.mockRejectedValueOnce(recusa()).mockRejectedValueOnce(recusa()).mockResolvedValueOnce('db');
  await expect(getConnection([1, 1, 1])).resolves.toBe('db');
  expect(attachComTimeout).toHaveBeenCalledTimes(3);
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining('login aceito na tentativa 3'));
});

test('recusa que persiste: desiste depois de todas as esperas', async () => {
  attachComTimeout.mockRejectedValue(recusa());
  await expect(getConnection([1, 1, 1])).rejects.toThrow(/not defined/);
  expect(attachComTimeout).toHaveBeenCalledTimes(4);
});

test('outro erro (banco fora do ar) não é repetido', async () => {
  attachComTimeout.mockRejectedValue(new Error('Timeout ao conectar no Firebird'));
  await expect(getConnection([1, 1, 1])).rejects.toThrow(/Timeout/);
  expect(attachComTimeout).toHaveBeenCalledTimes(1);
});
