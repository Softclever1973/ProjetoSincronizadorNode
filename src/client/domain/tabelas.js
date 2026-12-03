/**
 * Configuração de todas as tabelas que o cliente sincroniza da matriz.
 *
 * Cada entrada é criada pela factory `tabela()`, que aplica os valores padrão
 * e garante que todos os campos obrigatórios estejam presentes.
 *
 * Campos disponíveis (ver typedef TabelaConfig abaixo):
 *   nome             — nome da tabela no banco (obrigatório)
 *   pk               — PK simples (string) ou composta (string[]) (obrigatório)
 *   grupo            — grupo lógico, use as constantes GRUPOS (obrigatório)
 *   temDelete        — se deve buscar registros deletados no servidor (padrão: true)
 *   filtroFilial     — coluna para filtrar por filial (ex: 'ID_LOJA'); null = tabela global
 *                      Ativar somente após confirmar que a coluna existe no banco KR.
 *   filtroFilialViaFK — FK para uma tabela que já tem filtroFilial (ex: 'ID_PEDIDO');
 *                      null = filtro direto ou nenhum filtro
 *   endpoint         — rota do servidor; null usa TSMSincronizacao/RegistrosParaAtualizar
 *   generator        — generator Firebird para avançar após colisão de PK na filial;
 *                      null = tabela somente recebida (filial não cria registros locais)
 *   colunaData       — coluna de data de negócio para a política de retenção de 2 anos;
 *                      null = cadastro/referência sem expiração por data
 *   defaultAtivo     — se a tabela começa ativa no painel de configurações (padrão: false)
 *   parametroAtivo   — { id, valor }: o parâmetro decide o sync (PARAMETROS(id) = valor → ativa,
 *                      senão inativa) e o toggle fica travado; null = decide o toggle
 *
 * Ordem importa: tabelas referenciadas por FK devem vir antes das dependentes.
 */

// ── Tipo ─────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} FKRef
 * @property {string}  coluna         — coluna nesta tabela que referencia outra
 * @property {string}  tabela         — nome da tabela referenciada
 * @property {boolean} [traduzirSrvId] — se true, o valor armazenado é um SRV_ID e deve
 *                                       ser traduzido para o PK local antes do UPSERT
 * @property {string}  [pkRef]        — nome da coluna PK na tabela referenciada (obrigatório
 *                                       quando traduzirSrvId=true)
 */

/**
 * @typedef {Object} TabelaConfig
 * @property {string}           nome
 * @property {string|string[]}  pk
 * @property {string}           grupo
 * @property {boolean}          temDelete
 * @property {string|null}      filtroFilial
 * @property {string|null}      filtroFilialViaFK
 * @property {string|null}      filtroFilialViaTabela — tabela pai do filtroFilialViaFK (derivada de fks)
 * @property {string|null}      endpoint
 * @property {string|null}      generator
 * @property {string|null}      colunaData
 * @property {boolean}          defaultAtivo
 * @property {{ id: number, valor: string }|null} parametroAtivo
 * @property {boolean}          srvId            — servidor atribui e rastreia um SRV_ID global para esta tabela
 * @property {FKRef[]}          fks              — FKs para outras tabelas sincronizadas (topological sort)
 * @property {string[]}         colunasAbsolutas — colunas cujo valor absoluto deve ser enviado ao servidor (push)
 * @property {string[]}         blobsNaoEnviados — BLOBs de texto que o push não lê nem envia (o pull nunca apaga BLOB com null)
 * @property {{ coluna: string, colunaRef: string, negativoQuando: string[] }} [normalizarSinal]
 *   — ao receber do servidor (pull), nega `coluna` quando `colunaRef` contém qualquer string de `negativoQuando`
 *     e o valor atual é positivo (ex: QTDE em MOVIMENTACOES — servidor usa positivo, Firebird espera negativo)
 */

// ── Constantes de grupo ───────────────────────────────────────────────────────

const GRUPOS = Object.freeze({
  AUXILIARES: 'Auxiliares',
  CADASTROS: 'Cadastros',
  PRODUTOS: 'Produtos',
  CLIENTES: 'Clientes',
  FORNECEDORES: 'Fornecedores',
  FINANCEIRO: 'Financeiro',
  TRANSPORTADORES: 'Transportadores',
  VENDEDORES: 'Vendedores',
  PEDIDOS: 'Pedidos',
  KITS: 'Kits',
});

// ── Factory ───────────────────────────────────────────────────────────────────

/**
 * Cria uma entrada de tabela aplicando os valores padrão.
 * Informe apenas os campos que diferem do padrão.
 *
 * @param {Pick<TabelaConfig, 'nome'|'pk'|'grupo'> & Partial<TabelaConfig>} config
 * @returns {TabelaConfig}
 */
function tabela({
  nome,
  pk,
  grupo,
  temDelete = true,
  filtroFilial = null,
  filtroFilialViaFK = null,
  endpoint = null,
  generator = null,
  colunaData = null,
  defaultAtivo = false,
  parametroAtivo = null,
  srvId = false,
  fks = [],
  colunasAbsolutas = [],
  normalizarSinal = null,
  blobsNaoEnviados = [],
}) {
  // Tabela pai do filtroFilialViaFK, tirada da própria FK — falha na carga se não houver FK correspondente.
  let filtroFilialViaTabela = null;
  if (filtroFilialViaFK) {
    filtroFilialViaTabela = fks.find(f => f.coluna === filtroFilialViaFK)?.tabela ?? null;
    if (!filtroFilialViaTabela) throw new Error(`tabelas.js: ${nome}.filtroFilialViaFK='${filtroFilialViaFK}' sem FK correspondente em fks`);
  }
  return { nome, pk, grupo, temDelete, filtroFilial, filtroFilialViaFK, filtroFilialViaTabela, endpoint, generator, colunaData, defaultAtivo, parametroAtivo, srvId, fks, colunasAbsolutas, normalizarSinal, blobsNaoEnviados };
}

// ── Lista de tabelas ──────────────────────────────────────────────────────────

/** @type {TabelaConfig[]} */
const TABELAS = [

  // ── Auxiliares ──────────────────────────────────────────────────────────────
  tabela({ nome: 'UNIDADES', pk: 'UNIDADE', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'AUX_CLASSIFICACOES_FISCAIS', pk: 'ID_AUX_CLASSIFICACAO_FISCAL', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'AUX_CODIFICACAO_GRUPOS', pk: 'SIGLA_GRUPO', grupo: GRUPOS.AUXILIARES, temDelete: false, defaultAtivo: true }),
  tabela({ nome: 'AUX_ESPECIES_EMBALAGENS', pk: 'ID_AUX_ESPECIE_EMBALAGEM', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'AUX_GENERICA', pk: ['SUB_TABELA', 'ID_SUB_TABELA'], grupo: GRUPOS.AUXILIARES, temDelete: false, defaultAtivo: true }),
  tabela({ nome: 'AUX_PAISES_BACEN', pk: 'ID_AUX_PAIS_BACEN', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'AUX_PARCELAS_PAGAMENTOS', pk: 'ID_AUX_PARCELA_PAGAMENTO', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'FORMAS_DE_PAGAMENTOS', pk: 'ID_FORMA_DE_PAGAMENTO', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'AUX_SITUACOES_TRIBUTARIAS', pk: 'ID_SITUACAO_TRIBUTARIA', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'AUX_SUB_GRUPOS', pk: 'ID_AUX_SUB_GRUPO', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'AUX_MOEDAS', pk: 'SIGLA_MOEDA', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  tabela({ nome: 'EMPRESAS', pk: 'ID_EMPRESA', grupo: GRUPOS.AUXILIARES, defaultAtivo: true }),
  // Sem PK/índice único declarado no Firebird; TIPO_OPERACAO (código curto, ex. "DV") é a chave
  // usada na prática pela aplicação Delphi e por NOTAS_FISCAIS.TIPO_OPERACAO — confirmado sem
  // duplicatas em produção antes de usar como pk aqui.
  tabela({ nome: 'TIPOS_DE_OPERACOES', pk: 'TIPO_OPERACAO', grupo: GRUPOS.AUXILIARES, temDelete: false, defaultAtivo: true }),

  // ── Cadastros base ──────────────────────────────────────────────────────────
  tabela({ nome: 'CENTROS_DE_CUSTO', pk: 'CODIGO_CENTRO_DE_CUSTO', grupo: GRUPOS.CADASTROS }),
  tabela({ nome: 'CLASSIFICACOES', pk: 'ID_CLASSIFICACAO', grupo: GRUPOS.CADASTROS }),
  // Opções do "Regime de Tributação" do cliente no site.
  tabela({ nome: 'CODIGOS_REGIMES_TRIBUTARIOS', pk: 'ID_CODIGO_REGIME_TRIBUTARIO', grupo: GRUPOS.CADASTROS, defaultAtivo: true }),
  tabela({ nome: 'CONTAS', pk: 'REDUZIDO', grupo: GRUPOS.CADASTROS }),
  tabela({ nome: 'DEPARTAMENTOS', pk: 'SIGLA_DEPARTAMENTO', grupo: GRUPOS.CADASTROS }),
  // Lista de preços: parâmetro 117 = S indica que o cliente usa o recurso.
  // Generator usado pelo sincronizador Delphi antigo (classRequisicoes.pas); listas também nascem no site.
  tabela({ nome: 'LISTA_PRECOS', pk: 'ID_LISTA', grupo: GRUPOS.CADASTROS, generator: 'NOVA_LISTA_PRECOS', parametroAtivo: { id: 117, valor: 'S' } }),
  tabela({ nome: 'TIPOS_PRODUTOS', pk: 'ID_TIPO_PRODUTO', grupo: GRUPOS.CADASTROS }),

  // ── Produtos ────────────────────────────────────────────────────────────────
  tabela({
    nome: 'PRODUTOS',
    pk: 'ID_PRODUTO',
    grupo: GRUPOS.PRODUTOS,
    endpoint: 'TSMProdutos/ProdutosParaAtualizar',
    generator: 'NOVO_PRODUTO',
    defaultAtivo: true,
    srvId: true,
  }),
  tabela({ nome: 'PRODUTOS_GRADES', pk: 'ID_PRODUTO_GRADE', grupo: GRUPOS.PRODUTOS, generator: 'NOVO_PRODUTOS_GRADES', srvId: true, fks: [{ coluna: 'ID_PRODUTO', tabela: 'PRODUTOS' }] }),
  tabela({ nome: 'PRODUTOS_X_LISTA', pk: 'ID_PRODUTO_X_LISTA', grupo: GRUPOS.PRODUTOS, generator: 'NOVO_PRODUTO_X_LISTA', srvId: true, parametroAtivo: { id: 117, valor: 'S' }, fks: [{ coluna: 'ID_PRODUTO', tabela: 'PRODUTOS' }] }),
  tabela({
    nome: 'MOVIMENTACOES',
    pk: 'ID_MOVIMENTACAO',
    grupo: GRUPOS.PRODUTOS,
    generator: 'NOVA_MOVIMENTACAO',
    colunaData: 'DATA',
    defaultAtivo: true,
    srvId: true,
    fks: [{ coluna: 'ID_PRODUTO', tabela: 'PRODUTOS', traduzirSrvId: true, pkRef: 'ID_PRODUTO' }],
    // Pull: servidor (pré-fix) mandava QUANTIDADE positivo em Saídas — nega antes de gravar
    // pro Sirius Delphi subtrair certo. Registros criados pelo web já chegam negativos;
    // guard qtde>0 evita dupla negação.
    normalizarSinal: { coluna: 'QUANTIDADE', colunaRef: 'TIPO_MOVIMENTACAO', negativoQuando: ['Saída'] },
  }),

  // ── Clientes ────────────────────────────────────────────────────────────────
  // Candidatas a filtroFilial: 'ID_LOJA' — confirmar colunas no banco KR antes de ativar
  tabela({ nome: 'CLIENTES', pk: 'ID_CLIENTE', grupo: GRUPOS.CLIENTES, generator: 'NOVO_CLIENTE', defaultAtivo: true, srvId: true }),
  tabela({ nome: 'CLIENTES_X_ENTREGA', pk: 'ID_CLIENTE_X_ENTREGA', grupo: GRUPOS.CLIENTES, generator: 'NOVO_CLIENTES_X_ENTREGA', srvId: true, fks: [{ coluna: 'ID_CLIENTE', tabela: 'CLIENTES' }] }),
  tabela({ nome: 'ENDERECOS_DE_RETIRADA', pk: 'ID_ENDERECO_DE_RETIRADA', grupo: GRUPOS.CLIENTES }),

  // ── Fornecedores ────────────────────────────────────────────────────────────
  tabela({ nome: 'FORNECEDORES', pk: 'ID_FORNECEDOR', grupo: GRUPOS.FORNECEDORES, generator: 'NOVO_FORNECEDOR', defaultAtivo: true, srvId: true }),
  tabela({ nome: 'FORN_CONTATOS_ADICIONAIS', pk: 'ID_FORN_CONTATO_ADICIONAL', grupo: GRUPOS.FORNECEDORES, generator: 'NOVO_FORN_CONTATO_ADICIONAL', srvId: true, fks: [{ coluna: 'ID_FORNECEDOR', tabela: 'FORNECEDORES' }] }),
  tabela({ nome: 'FORMAS_DE_PAGAMENTOS_SISPAG', pk: 'ID_FORMA_DE_PAGAMENTO_SISPAG', grupo: GRUPOS.FORNECEDORES }),

  // ── Transportadores ─────────────────────────────────────────────────────────
  tabela({ nome: 'TRANSPORTADORES', pk: 'ID_TRANSPORTADOR', grupo: GRUPOS.TRANSPORTADORES, generator: 'TRANSPORTADOR', defaultAtivo: true, srvId: true }),
  tabela({ nome: 'TRANSP_CONTATOS_ADICIONAIS', pk: 'ID_TRANS_CONTATO_ADICIONAL', grupo: GRUPOS.TRANSPORTADORES, generator: 'NOVO_TRANSP_CONTATO_ADICIONAL', srvId: true, fks: [{ coluna: 'ID_TRANSPORTADOR', tabela: 'TRANSPORTADORES' }] }),
  tabela({ nome: 'TRANSPORTADORES_PLACAS', pk: 'ID_TRANSPORTADOR_PLACA', grupo: GRUPOS.TRANSPORTADORES, generator: 'TRANSPORTADOR_PLACA', srvId: true, fks: [{ coluna: 'ID_TRANSPORTADOR', tabela: 'TRANSPORTADORES' }] }),

  // ── Vendedores / Representantes ─────────────────────────────────────────────
  // Candidatas a filtroFilial: 'ID_LOJA' — confirmar colunas no banco KR antes de ativar
  tabela({ nome: 'VENDEDORES', pk: 'ID_VENDEDOR', grupo: GRUPOS.VENDEDORES, defaultAtivo: true }),
  tabela({ nome: 'REPRESENTANTES', pk: 'ID_REPRESENTANTE', grupo: GRUPOS.VENDEDORES, generator: 'NOVO_REPRESENTANTE', srvId: true }),
  tabela({ nome: 'SUPERVISORES', pk: 'ID_SUPERVISOR', grupo: GRUPOS.VENDEDORES }),

  // ── Pedidos ─────────────────────────────────────────────────────────────────
  // colunaData: 'DATA_HORA' — coluna timestamp do pedido. Ajuste se o nome diferir no seu banco.
  tabela({
    nome: 'PEDIDOS',
    pk: 'ID_PEDIDO',
    grupo: GRUPOS.PEDIDOS,
    filtroFilial: 'ID_LOJA',
    generator: 'NOVO_PEDIDO',
    colunaData: 'DATA_HORA',
    defaultAtivo: true,
    srvId: true,
    // XML/impressão do SAT: grandes e sem uso no site.
    blobsNaoEnviados: ['XML_SAT', 'XML_CANC_SAT', 'SAT_IMP_TXT'],
  }),
  tabela({
    nome: 'PEDIDOS_ITENS',
    pk: 'ID_PEDIDO_ITEM',
    grupo: GRUPOS.PEDIDOS,
    filtroFilialViaFK: 'ID_PEDIDO',
    generator: 'NOVO_PEDIDO_ITEM',
    defaultAtivo: true,
    srvId: true,
    fks: [{ coluna: 'ID_PEDIDO', tabela: 'PEDIDOS' }],
  }),
  tabela({
    nome: 'PEDIDOS_PARCELAS_PAGAMENTOS',
    pk: ['ID_PEDIDO', 'PARCELA'],
    grupo: GRUPOS.PEDIDOS,
    temDelete: false,
    filtroFilialViaFK: 'ID_PEDIDO',
    defaultAtivo: true,
    fks: [{ coluna: 'ID_PEDIDO', tabela: 'PEDIDOS' }],
  }),

  // ── Kits ────────────────────────────────────────────────────────────────────
  tabela({ nome: 'KITS_PRODUTOS', pk: 'ID_KIT_PRODUTO', grupo: GRUPOS.KITS }),
  tabela({ nome: 'KITS_ITENS_PROD', pk: 'ID_KIT_ITEM_PROD', grupo: GRUPOS.KITS }),
  tabela({ nome: 'KITS_ITENS_SUB_PROD', pk: 'ID_KIT_ITEM_SUB_PROD', grupo: GRUPOS.KITS }),

  // ── Financeiro ──────────────────────────────────────────────────────────────
  tabela({
    nome: 'A_RECEBER',
    pk: 'ID_A_RECEBER',
    grupo: GRUPOS.FINANCEIRO,
    filtroFilial: 'ID_LOJA',
    generator: 'GEN_A_RECEBER',
    colunaData: 'VENCIMENTO',
    defaultAtivo: true,
    srvId: true,
    fks: [
      { coluna: 'ID_CLIENTE', tabela: 'CLIENTES', traduzirSrvId: true, pkRef: 'ID_CLIENTE' },
      { coluna: 'ID_PEDIDO', tabela: 'PEDIDOS', traduzirSrvId: true, pkRef: 'ID_PEDIDO' },
    ],
  }),

  tabela({
    nome: 'A_PAGAR',
    pk: 'ID_A_PAGAR',
    grupo: GRUPOS.FINANCEIRO,
    filtroFilial: 'ID_LOJA',
    generator: 'GEN_A_PAGAR',  // confirmar nome no Firebird
    colunaData: 'VENCIMENTO',
    defaultAtivo: true,
    srvId: true,
    fks: [
      { coluna: 'ID_FORNECEDOR', tabela: 'FORNECEDORES', traduzirSrvId: true, pkRef: 'ID_FORNECEDOR' },
      { coluna: 'ID_PEDIDO', tabela: 'PEDIDOS', traduzirSrvId: true, pkRef: 'ID_PEDIDO' },
    ],
  }),

  tabela({
    nome: 'NOTAS_FISCAIS',
    pk: 'ID_NOTA_FISCAL',
    grupo: GRUPOS.FINANCEIRO,
    filtroFilial: 'ID_LOJA',
    generator: 'NOTA_FISCAL',
    colunaData: 'DATA_EMISSAO',
    defaultAtivo: true,
    srvId: true,
    fks: [
      { coluna: 'ID_CLIENTE', tabela: 'CLIENTES', traduzirSrvId: true, pkRef: 'ID_CLIENTE' },
      { coluna: 'ID_EMPRESA', tabela: 'EMPRESAS' },
    ],
  }),
  tabela({
    nome: 'NOTAS_FISCAIS_ITENS',
    pk: 'ID_NOTA_FISCAL_ITEM',
    grupo: GRUPOS.FINANCEIRO,
    filtroFilialViaFK: 'ID_NOTA_FISCAL',
    generator: 'NOTA_FISCAL_ITEM',
    defaultAtivo: true,
    srvId: true,
    fks: [
      { coluna: 'ID_NOTA_FISCAL', tabela: 'NOTAS_FISCAIS' },
      { coluna: 'ID_PRODUTO', tabela: 'PRODUTOS', traduzirSrvId: true, pkRef: 'ID_PRODUTO' },
    ],
  }),

  // ── Sync4Market (desativado — tabelas não existem neste banco) ───────────────
  // tabela({ nome: 'SYNC_4M_PRODUTOS',    pk: 'ID_4M_PRODUTO',    grupo: 'Sync4Market' }),
  // tabela({ nome: 'SYNC_4M_PROD_CANAIS', pk: 'ID_4M_PROD_CANAL', grupo: 'Sync4Market' }),
  // tabela({ nome: 'SYNC_4M_PROD_IMGS',   pk: 'ID_4M_PROD_IMG',   grupo: 'Sync4Market' }),
  // tabela({ nome: 'SYNC_4M_PROMOCOES',   pk: 'ID_4M_PROMOCAO',   grupo: 'Sync4Market' }),
];

module.exports = TABELAS;
