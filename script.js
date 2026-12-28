/**
 * Conversor de Moedas em JavaScript Puro (Vanilla JS)
 *
 * API utilizada: ExchangeRate-API (Open Access)
 * Documentação: https://www.exchangerate-api.com/docs/free
 * Endpoint: https://open.er-api.com/v6/latest/{MOEDA_BASE}
 *
 * Por que esta API?
 * - Gratuita e não exige chave de API (API Key)
 * - Suporta mais de 160 moedas (incluindo BRL, USD, EUR, ARS, etc.)
 * - Permite requisições direto do navegador (CORS habilitado)
 */

// ============================================================================
// 1. CONFIGURAÇÕES E CACHE EM MEMÓRIA
// ============================================================================

const API_BASE_URL = 'https://open.er-api.com/v6/latest';

/**
 * Usamos um Map para guardar em memória as cotações já consultadas.
 * Isso evita fazer requisições repetidas para a mesma moeda base,
 * deixando a aplicação mais rápida e respeitando as boas práticas da API.
 *
 * Estrutura armazenada:
 * chave: código da moeda base (ex: "USD")
 * valor: { rates: { BRL: 5.xx, ... }, nextUpdateUnix: 1717200001 }
 */
const cacheCotacoes = new Map();

// ============================================================================
// 2. SELEÇÃO DOS ELEMENTOS DO DOM
// ============================================================================

const form = document.getElementById('converter-form');
const inputValor = document.getElementById('oamount');
const selectOrigem = document.getElementById('sel1');
const selectDestino = document.getElementById('sel2');
const botaoInverter = document.getElementById('swapBtn');
const botaoConverter = document.getElementById('convertBtn');
const caixaErro = document.getElementById('errorMessage');
const textoValorFinal = document.querySelector('.finalValue');
const textoTaxaCambio = document.getElementById('exchangeRate');

// ============================================================================
// 3. FUNÇÕES AUXILIARES DE INTERFACE (UI)
// ============================================================================

/**
 * Formata um número como moeda usando a API nativa Intl.NumberFormat.
 * Exemplo: formatarMoeda(1234.5, 'BRL') -> "R$ 1.234,50"
 *
 * @param {number} valor - Número a ser formatado.
 * @param {string} codigoMoeda - Código ISO 4217 da moeda (ex: "USD", "BRL").
 * @param {number} casasDecimaisMax - Quantidade máxima de casas decimais.
 * @returns {string} Valor formatado no padrão pt-BR.
 */
function formatarMoeda(valor, codigoMoeda, casasDecimaisMax = 2) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: codigoMoeda,
        minimumFractionDigits: 2,
        maximumFractionDigits: casasDecimaisMax,
    }).format(valor);
}

/**
 * Exibe uma mensagem de erro amigável no alerta do Bootstrap.
 * @param {string} mensagem - Texto explicando o problema ao usuário.
 */
function exibirErro(mensagem) {
    caixaErro.textContent = mensagem;
    caixaErro.classList.remove('d-none');
}

/**
 * Oculta o alerta de erro.
 */
function limparErro() {
    caixaErro.textContent = '';
    caixaErro.classList.add('d-none');
}

/**
 * Alterna o estado visual de carregamento enquanto a API responde.
 * Desabilitar o botão evita que o usuário clique várias vezes seguidas.
 *
 * @param {boolean} carregando - true durante a requisição, false ao finalizar.
 */
function definirCarregamento(carregando) {
    botaoConverter.disabled = carregando;
    botaoInverter.disabled = carregando;
    botaoConverter.textContent = carregando ? 'Convertendo...' : 'Converter';
}

// ============================================================================
// 4. COMUNICAÇÃO COM A API (FETCH + ASYNC/AWAIT)
// ============================================================================

/**
 * Busca as taxas de câmbio a partir de uma moeda base.
 * Primeiro verifica se já existe uma cotação válida no cache em memória.
 *
 * @param {string} moedaBase - Código da moeda de origem (ex: "USD").
 * @returns {Promise<Record<string, number>>} Objeto com as taxas de conversão.
 */
async function buscarTaxasDeCambio(moedaBase) {
    const agoraEmSegundos = Date.now() / 1000;
    const dadosEmCache = cacheCotacoes.get(moedaBase);

    // Se já temos os dados em cache e eles ainda não expiraram, retornamos direto
    if (dadosEmCache && agoraEmSegundos < dadosEmCache.nextUpdateUnix) {
        return dadosEmCache.rates;
    }

    // Faz a requisição HTTP GET para a API
    const resposta = await fetch(`${API_BASE_URL}/${encodeURIComponent(moedaBase)}`);

    // O fetch só lança exceção em falhas de rede; erros HTTP (404, 500)
    // precisam ser verificados manualmente pela propriedade resposta.ok
    if (!resposta.ok) {
        throw new Error(`Erro na comunicação com a API (status ${resposta.status}).`);
    }

    // Converte o corpo da resposta de JSON (texto) para objeto JavaScript
    const dados = await resposta.json();

    // Valida se a própria API retornou sucesso no JSON
    if (dados.result !== 'success' || !dados.rates) {
        throw new Error('A API não retornou as taxas de câmbio esperadas.');
    }

    // Salva no cache usando o horário da próxima atualização informado pela API
    cacheCotacoes.set(moedaBase, {
        rates: dados.rates,
        nextUpdateUnix: dados.time_next_update_unix || agoraEmSegundos + 3600,
    });

    return dados.rates;
}

// ============================================================================
// 5. LÓGICA PRINCIPAL DE CONVERSÃO
// ============================================================================

/**
 * Valida os campos do formulário, obtém a taxa de câmbio e atualiza a tela.
 */
async function converterMoeda() {
    limparErro();

    const valorTexto = inputValor.value.trim();
    const valor = Number.parseFloat(valorTexto);
    const moedaOrigem = selectOrigem.value;
    const moedaDestino = selectDestino.value;

    // Validação dos dados informados pelo usuário
    if (valorTexto === '' || Number.isNaN(valor) || valor < 0) {
        exibirErro('Digite um valor numérico válido maior ou igual a zero.');
        inputValor.focus();
        return;
    }

    if (!moedaOrigem || !moedaDestino) {
        exibirErro('Selecione a moeda de origem e a moeda de destino.');
        return;
    }

    // Caso especial: origem e destino iguais (não precisa chamar a API)
    if (moedaOrigem === moedaDestino) {
        textoValorFinal.textContent = formatarMoeda(valor, moedaDestino);
        textoTaxaCambio.textContent = `1 ${moedaOrigem} = ${formatarMoeda(1, moedaDestino)}`;
        return;
    }

    definirCarregamento(true);

    try {
        const taxas = await buscarTaxasDeCambio(moedaOrigem);
        const taxaDestino = taxas[moedaDestino];

        if (typeof taxaDestino !== 'number') {
            throw new Error(`A moeda "${moedaDestino}" não está disponível na API.`);
        }

        // Cálculo da conversão
        const valorConvertido = valor * taxaDestino;

        // Atualiza o resultado principal e a taxa unitária (até 4 casas decimais)
        textoValorFinal.textContent = formatarMoeda(valorConvertido, moedaDestino);
        textoTaxaCambio.textContent = `1 ${moedaOrigem} = ${formatarMoeda(taxaDestino, moedaDestino, 4)}`;
    } catch (erro) {
        // Mostra o detalhe técnico no console para depuração e uma mensagem clara na tela
        console.error('Falha ao converter moeda:', erro);
        exibirErro('Não foi possível obter a cotação no momento. Verifique sua conexão e tente novamente.');
        textoValorFinal.textContent = '—';
        textoTaxaCambio.textContent = '';
    } finally {
        // O bloco finally sempre executa (dando certo ou erro), garantindo que o botão volte ao normal
        definirCarregamento(false);
    }
}

// ============================================================================
// 6. FUNÇÕES DOS BOTÕES INVERTER E LIMPAR
// ============================================================================

/**
 * Troca os valores selecionados entre os campos "De" e "Para".
 */
function inverterMoedas() {
    const origemAtual = selectOrigem.value;
    selectOrigem.value = selectDestino.value;
    selectDestino.value = origemAtual;

    // Se já houver um valor digitado e ambas as moedas selecionadas, reconverte automaticamente
    if (inputValor.value.trim() !== '' && selectOrigem.value && selectDestino.value) {
        converterMoeda();
    }
}

/**
 * Restaura o estado inicial da área de resultado quando o formulário é limpo.
 */
function limparResultado() {
    limparErro();
    textoValorFinal.textContent = '—';
    textoTaxaCambio.textContent = '';
    inputValor.focus();
}

// ============================================================================
// 7. REGISTRO DOS EVENTOS (EVENT LISTENERS)
// ============================================================================

// Evento de envio do formulário (disparado ao clicar em "Converter" ou pressionar Enter)
form.addEventListener('submit', (evento) => {
    // Impede o comportamento padrão do navegador de recarregar a página
    evento.preventDefault();
    converterMoeda();
});

// Evento de clique no botão de inverter moedas (⇄)
botaoInverter.addEventListener('click', inverterMoedas);

// Evento disparado quando o botão type="reset" ("Limpar") limpa o formulário
form.addEventListener('reset', limparResultado);
