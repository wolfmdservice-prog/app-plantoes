// Estado do app, gravado no próprio aparelho (localStorage).
// As funções que mudam o estado recebem o estado como parâmetro, para poderem
// ser testadas no Node; o objeto `store` cuida de gravar e avisar as telas.

import { novoId, hoje, somaMeses, somaDias, chaveMes, dataNoMes, parseData, arred, somaHoras, duracaoHoras } from './util.js';
import { dataPagamento } from './regras.js';
import { datasDaRecorrencia } from './recorrencia.js';
import { valorSugerido, horarioDoPeriodo, contaNoTotal, eh6h, faixaDoPlantao } from './calculos.js';
import { unidades, carimbar, metaVazia, montar, metaDoDocumento } from './sincronia.js';

export const VERSAO_DADOS = 2;
const CHAVE = 'app-plantoes:v1';
const HORIZONTE_MESES = 12;

export const PALETA = [
  { nome: 'Ciano', hex: '#00E5FF' },
  { nome: 'Âmbar', hex: '#FFB300' },
  { nome: 'Magenta', hex: '#FF4FD8' },
  { nome: 'Limão', hex: '#C6FF00' },
  { nome: 'Laranja', hex: '#FF6E40' },
  { nome: 'Violeta', hex: '#B388FF' },
  { nome: 'Azul', hex: '#448AFF' },
  { nome: 'Vermelho', hex: '#FF5252' },
  { nome: 'Branco', hex: '#E0F2F1' },
];

export const TIPOS_PAGAMENTO = ['PJ', 'Dividendos', 'Cooperativa', 'RPA', 'CLT', 'Outro'];

// Nome por extenso de cada tipo, para listas, relatórios e o total do ano.
export const NOME_TIPO_PAGAMENTO = {
  PJ: 'PJ', Dividendos: 'Dividendos (Sociedade Médica)', Cooperativa: 'Cooperativa', RPA: 'RPA', CLT: 'CLT', Outro: 'Outro',
};

export function nomeTipoPagamento(t) {
  return NOME_TIPO_PAGAMENTO[t] || t || '';
}

export function estadoVazio() {
  return {
    versao: VERSAO_DADOS,
    iniciado: false,
    servicos: [],
    plantoes: [],
    recorrencias: [],
    pagamentos: [],
    calotes: [],
    feriadosExtras: [],
    ajustes: {
      diaInicio: '07:00',
      noiteInicio: '19:00',
      semanaComeca: 0,
      ultimoBackup: null,
      ultimoServico: null,
      ocultos: [],
      unir24h: true,
    },
  };
}

export function novoServico(dados = {}) {
  return {
    id: novoId(),
    nome: '',
    sigla: '',
    cor: PALETA[0].hex,
    endereco: '',
    cidade: '',
    tipoPagamento: 'PJ',
    valores: { dia: 0, noite: 0, h24: 0, hora: 0, adicional: 0 },
    descontoPct: 0,
    regra: { tipo: 'diaFixo', dia: 10, meses: 2, fecha: 25, dias: 30, diaSemana: 5 },
    ajuste: 'adiar',
    ativo: true,
    ...dados,
  };
}

// ---------- Plantões ----------

export function servicoPorId(state, id) {
  return state.servicos.find((s) => s.id === id) || null;
}

// duracao só existe em plantão de 6 horas (dia ou noite); 12 h e os outros não levam o campo.
function acertarDuracao(o) {
  if (Number(o.duracao) === 6 && (o.periodo === 'dia' || o.periodo === 'noite')) o.duracao = 6;
  else delete o.duracao;
}

function preencherPlantao(state, p) {
  const s = servicoPorId(state, p.servicoId);
  acertarDuracao(p);
  if (eh6h(p) && p.inicio) {
    // 6 horas com início escolhido: o fim é 6 h depois e o período segue o horário de início.
    p.periodo = faixaDoPlantao({ periodo: 'pers', inicio: p.inicio }, state.ajustes);
    p.fim = somaHoras(p.inicio, 6);
  } else if (p.periodo !== 'pers') {
    const h = horarioDoPeriodo(p.periodo, state.ajustes, p.duracao);
    p.inicio = h.inicio;
    p.fim = h.fim;
  }
  if (p.valor === undefined || p.valor === null || p.valor === '') {
    p.valor = valorSugerido(s, p.periodo, p.data, p.inicio, p.fim, state.feriadosExtras, p.duracao);
    p.valorManual = false;
  }
  if (p.status !== 'pago' || !p.dataPagamento) p.dataPagamento = dataPagamento(p.data, s, state.feriadosExtras);
  return p;
}

export function salvarPlantao(state, dados) {
  const existente = dados.id ? state.plantoes.find((p) => p.id === dados.id) : null;
  if (existente) {
    Object.assign(existente, dados);
    preencherPlantao(state, existente);
    return existente;
  }
  const p = preencherPlantao(state, {
    id: novoId(),
    status: 'agendado',
    trocadoCom: '',
    observacao: '',
    recorrenciaId: null,
    dataOrigem: null,
    editado: false,
    ...dados,
  });
  state.plantoes.push(p);
  state.ajustes.ultimoServico = p.servicoId;
  return p;
}

export function excluirPlantao(state, id) {
  state.plantoes = state.plantoes.filter((p) => p.id !== id);
  limparGruposCalote(state);
}

export function duplicarPlantao(state, id, novaData) {
  const o = state.plantoes.find((p) => p.id === id);
  if (!o) return null;
  const { id: _i, recorrenciaId: _r, dataOrigem: _d, dataPagamento: _p, naoUnir: _n, calote: _c, ...resto } = o;
  return salvarPlantao(state, { ...resto, data: novaData || o.data, status: 'agendado', editado: false });
}

// ---------- Dia + noite viram 24h ----------
// Quando o mesmo serviço tem um plantão de dia e um de noite na mesma data,
// os dois viram um só plantão de 24h. Regras:
// - só entram plantões que contam no total (cancelado e trocado ficam de fora);
// - pago não se mexe (o lote já foi recebido);
// - dois plantões de séries fixas não se unem, para as séries continuarem
//   editáveis; basta um deles ser avulso;
// - o plantão de série que entra na união vira exceção da série (não volta);
// - quem tocou em SEPARAR fica marcado com naoUnir e não se une de novo.

export function unir24hLigado(state) {
  return !state.ajustes || state.ajustes.unir24h !== false;
}

export function parDiaNoite(state, servicoId, data) {
  const ok = (x) => x.servicoId === servicoId && x.data === data && contaNoTotal(x) && x.status !== 'pago' && !x.naoUnir && !x.calote && !eh6h(x);
  const dia = state.plantoes.find((x) => ok(x) && x.periodo === 'dia');
  const noite = state.plantoes.find((x) => ok(x) && x.periodo === 'noite');
  if (!dia || !noite) return null;
  if (dia.recorrenciaId && noite.recorrenciaId) return null;
  return { dia, noite };
}

function virarExcecao(state, p) {
  if (!p.recorrenciaId) return;
  const rec = state.recorrencias.find((r) => r.id === p.recorrenciaId);
  if (rec) rec.excecoes = [...new Set([...(rec.excecoes || []), p.dataOrigem || p.data])];
}

// Exclusão rápida de uma faixa: num plantão de 24h tira só o período tocado (o outro fica como 12h);
// em qualquer outro, exclui o plantão (num plantão fixo, só o daquele dia).
// Devolve o que sobrou (plantão de 12h) ou null quando o plantão saiu inteiro.
export function tirarPeriodo(state, id, faixa) {
  const p = state.plantoes.find((x) => x.id === id);
  if (!p) return null;
  if (p.periodo !== '24h' || (faixa !== 'dia' && faixa !== 'noite')) {
    excluirSerie(state, id, 'este');
    return null;
  }
  virarExcecao(state, p);
  const manual = !!p.valorManual;
  const resto = salvarPlantao(state, {
    id,
    periodo: faixa === 'dia' ? 'noite' : 'dia',
    valor: manual ? arred((Number(p.valor) || 0) / 2) : null,
    recorrenciaId: null,
    dataOrigem: null,
    naoUnir: false,
  });
  resto.valorManual = manual;
  return resto;
}

// ---------- Dois de 6 h viram 12 h ----------
// Dois plantões de 6 horas do mesmo serviço, na mesma data e no mesmo período (dia ou noite),
// viram um plantão de 12 h daquele período. Mesmas regras da união em 24h (pago, calote,
// SEPARAR e séries fixas ficam de fora). Depois disso a união em 24h pode acontecer.
export function parSeis(state, servicoId, data, faixa) {
  const ok = (x) => x.servicoId === servicoId && x.data === data && contaNoTotal(x) && x.status !== 'pago' && !x.naoUnir && !x.calote
    && eh6h(x) && x.periodo === faixa;
  const lista = state.plantoes.filter(ok).sort((a, b) => (a.inicio || '').localeCompare(b.inicio || ''));
  if (lista.length < 2) return null;
  const [a, b] = lista;
  if (a.recorrenciaId && b.recorrenciaId) return null;
  return { a, b };
}

export function unir6h(state, servicoId, data, faixa) {
  if (!unir24hLigado(state)) return null;
  const par = parSeis(state, servicoId, data, faixa);
  if (!par) return null;
  const { a, b } = par;
  virarExcecao(state, a);
  virarExcecao(state, b);
  const manual = !!(a.valorManual || b.valorManual);
  const obs = [a.observacao, b.observacao].map((x) => (x || '').trim()).filter(Boolean);
  const umDia = (x) => (x.valorManual ? Number(x.valor) || 0 : null);
  // Valor digitado num dos dois: soma o digitado com o sugerido do outro.
  const somaManual = manual ? arred([a, b].reduce((t, x) => t + (umDia(x) ?? (Number(x.valor) || 0)), 0)) : null;
  Object.assign(a, {
    periodo: faixa,
    status: a.status === 'realizado' && b.status === 'realizado' ? 'realizado' : 'agendado',
    valor: somaManual,
    valorManual: manual,
    observacao: [...new Set(obs)].join(' · '),
    trocadoCom: '',
    recorrenciaId: null,
    dataOrigem: null,
    editado: false,
  });
  delete a.duracao;
  preencherPlantao(state, a);
  a.valorManual = manual;
  excluirPlantao(state, b.id);
  return a;
}

// Une o par da data, se houver. Devolve o plantão de 24h ou null.
export function unir24h(state, servicoId, data) {
  if (!unir24hLigado(state)) return null;
  const par = parDiaNoite(state, servicoId, data);
  if (!par) return null;
  const { dia, noite } = par;
  virarExcecao(state, dia);
  virarExcecao(state, noite);
  const manual = !!(dia.valorManual || noite.valorManual);
  const obs = [dia.observacao, noite.observacao].map((x) => (x || '').trim()).filter(Boolean);
  Object.assign(dia, {
    periodo: '24h',
    status: dia.status === 'realizado' && noite.status === 'realizado' ? 'realizado' : 'agendado',
    valor: manual ? arred((Number(dia.valor) || 0) + (Number(noite.valor) || 0)) : null,
    valorManual: manual,
    observacao: [...new Set(obs)].join(' · '),
    trocadoCom: '',
    recorrenciaId: null,
    dataOrigem: null,
    editado: false,
  });
  preencherPlantao(state, dia);
  dia.valorManual = manual;
  excluirPlantao(state, noite.id);
  return dia;
}

// Procura pares nas datas indicadas ([{servicoId, data}]) e une todos.
// Devolve [{ p: plantão de 24h, ids: [id do dia, id da noite] }].
export function unirNasDatas(state, alvos) {
  const vistos = new Set();
  const unidos = [];
  if (!unir24hLigado(state)) return unidos;
  for (const a of alvos) {
    if (!a || !a.servicoId || !a.data) continue;
    const k = `${a.servicoId}|${a.data}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    // Primeiro, dois de 6 h no mesmo período viram 12 h; depois, dia + noite viram 24h.
    const ids6 = [];
    for (const faixa of ['dia', 'noite']) {
      const p6 = parSeis(state, a.servicoId, a.data, faixa);
      if (!p6) continue;
      const ids = [p6.a.id, p6.b.id];
      const p = unir6h(state, a.servicoId, a.data, faixa);
      if (p) { unidos.push({ p, ids, tipo: '12h' }); ids6.push(...ids); }
    }
    const par = parDiaNoite(state, a.servicoId, a.data);
    if (!par) continue;
    const ids = [...new Set([...ids6, par.dia.id, par.noite.id])];
    const p = unir24h(state, a.servicoId, a.data);
    if (p) {
      // Um 12 h que saiu de dois de 6 h e entrou num 24h: fica só o 24h no aviso.
      for (let i = unidos.length - 1; i >= 0; i--) if (unidos[i].tipo === '12h' && unidos[i].p.data === a.data && unidos[i].p.servicoId === a.servicoId) unidos.splice(i, 1);
      unidos.push({ p, ids, tipo: '24h' });
    }
  }
  return unidos;
}

// Texto curto do que foi unido, para os avisos.
export function textoUniao(unidos) {
  const n24 = unidos.filter((u) => u.tipo !== '12h');
  const n12 = unidos.filter((u) => u.tipo === '12h');
  const partes = [];
  const dd = (u) => u.p.data.split('-').reverse().slice(0, 2).join('/');
  if (n24.length === 1) partes.push(`Dia + noite em ${dd(n24[0])} viraram 24h.`);
  else if (n24.length > 1) partes.push(`${n24.length} dias com dia + noite viraram 24h.`);
  if (n12.length === 1) partes.push(`Dois de 6 h em ${dd(n12[0])} viraram um plantão de 12 h ${n12[0].p.periodo === 'dia' ? 'de dia' : 'de noite'}.`);
  else if (n12.length > 1) partes.push(`${n12.length} pares de plantões de 6 h viraram plantões de 12 h.`);
  return partes.join(' ');
}

// Marca plantões para não se unirem de novo (depois de SEPARAR).
export function marcarSeparados(state, ids) {
  for (const p of state.plantoes) if (ids.includes(p.id)) p.naoUnir = true;
}

// Todas as datas com plantão de um serviço (para conferir pares depois de mudar uma série).
export function alvosDoServico(state, servicoId) {
  return state.plantoes.filter((p) => p.servicoId === servicoId).map((p) => ({ servicoId, data: p.data }));
}


// ---------- Recorrências ----------

function plantaoDaRecorrencia(state, rec, data) {
  return preencherPlantao(state, {
    id: `${rec.id}-${data}`,
    servicoId: rec.servicoId,
    data,
    periodo: rec.periodo,
    ...(rec.duracao === 6 ? { duracao: 6 } : {}),
    inicio: rec.inicio,
    fim: rec.fim,
    valor: rec.valor === null || rec.valor === undefined ? undefined : rec.valor,
    valorManual: rec.valor !== null && rec.valor !== undefined,
    status: 'agendado',
    trocadoCom: '',
    observacao: rec.observacao || '',
    recorrenciaId: rec.id,
    dataOrigem: data,
    editado: false,
  });
}

// Cria as ocorrências que faltam, até 12 meses à frente.
export function gerarOcorrencias(state, hojeStr = hoje()) {
  const ate = somaMeses(hojeStr, HORIZONTE_MESES);
  let criadas = 0;
  for (const rec of state.recorrencias) {
    if (!rec.ativa) continue;
    const existentes = new Set(state.plantoes.filter((p) => p.recorrenciaId === rec.id).map((p) => p.dataOrigem));
    const excecoes = new Set(rec.excecoes || []);
    const inicioPausa = rec.retomadaEm || null;
    for (const d of datasDaRecorrencia(rec, ate)) {
      if (existentes.has(d) || excecoes.has(d)) continue;
      if (inicioPausa && d < inicioPausa) continue;
      state.plantoes.push(plantaoDaRecorrencia(state, rec, d));
      criadas++;
    }
  }
  return criadas;
}

export function criarRecorrencia(state, dados, hojeStr = hoje()) {
  const rec = {
    id: novoId(),
    servicoId: dados.servicoId,
    periodo: dados.periodo,
    duracao: dados.duracao,
    inicio: dados.inicio,
    fim: dados.fim,
    valor: dados.valor ?? null,
    observacao: dados.observacao || '',
    padrao: dados.padrao || 'semanal',
    intervalo: dados.intervalo || 1,
    diasSemana: dados.diasSemana || [],
    cicloDias: dados.cicloDias || 2,
    mensalModo: dados.mensalModo || 'dia',
    diaMes: dados.diaMes || 1,
    ordem: dados.ordem || 1,
    diaSemanaMes: dados.diaSemanaMes ?? 0,
    dataInicio: dados.dataInicio,
    terminoTipo: dados.terminoTipo || 'nunca',
    dataFim: dados.dataFim || null,
    ocorrencias: dados.ocorrencias || 10,
    excecoes: [],
    ativa: true,
  };
  horarioDaSerie(state, rec);
  state.recorrencias.push(rec);
  state.ajustes.ultimoServico = rec.servicoId;
  gerarOcorrencias(state, hojeStr);
  return rec;
}

function horarioDaSerie(state, rec) {
  acertarDuracao(rec);
  if (rec.duracao === 6 && rec.inicio) {
    rec.periodo = faixaDoPlantao({ periodo: 'pers', inicio: rec.inicio }, state.ajustes);
    rec.fim = somaHoras(rec.inicio, 6);
  } else if (rec.periodo !== 'pers') Object.assign(rec, horarioDoPeriodo(rec.periodo, state.ajustes, rec.duracao));
}

function preservar(p) {
  return p.status === 'pago' || p.status === 'realizado' || p.editado;
}

const CAMPOS_REC = ['servicoId', 'periodo', 'duracao', 'inicio', 'fim', 'valor', 'observacao', 'padrao', 'intervalo', 'diasSemana', 'cicloDias', 'mensalModo', 'diaMes', 'ordem', 'diaSemanaMes', 'terminoTipo', 'dataFim', 'ocorrencias'];

function encerrarAntesDe(state, rec, data) {
  // A série passa a terminar no dia anterior a `data`.
  rec.terminoTipo = 'data';
  rec.dataFim = somaDias(data, -1);
  state.plantoes = state.plantoes.filter((p) => !(p.recorrenciaId === rec.id && p.dataOrigem >= data && !(p.status === 'pago' || p.status === 'realizado')));
  if (rec.dataFim < rec.dataInicio) removerRecorrencia(state, rec.id);
}

function removerRecorrencia(state, recId) {
  state.recorrencias = state.recorrencias.filter((r) => r.id !== recId);
  for (const p of state.plantoes) if (p.recorrenciaId === recId) p.recorrenciaId = null;
}

// escopo: 'este' | 'proximos' | 'todos'
// dadosPlantao: campos do plantão; dadosRec: padrão de repetição do formulário (ou null)
export function editarSerie(state, plantaoId, dadosPlantao, dadosRec, escopo, hojeStr = hoje()) {
  const p = state.plantoes.find((x) => x.id === plantaoId);
  if (!p) return;
  const rec = state.recorrencias.find((r) => r.id === p.recorrenciaId);
  if (!rec || escopo === 'este') {
    salvarPlantao(state, { ...dadosPlantao, id: plantaoId, editado: !!rec });
    return;
  }
  if (escopo === 'proximos') {
    const inicio = p.dataOrigem || p.data;
    const original = { ...rec };
    encerrarAntesDe(state, rec, inicio);
    excluirPlantao(state, plantaoId);
    const base = { ...original, ...(dadosRec || {}), ...pick(dadosPlantao, ['servicoId', 'periodo', 'duracao', 'inicio', 'fim', 'observacao']) };
    base.valor = dadosPlantao.valorManual ? dadosPlantao.valor : null;
    base.dataInicio = dadosPlantao.data || inicio;
    if (base.terminoTipo === 'ocorrencias') base.terminoTipo = 'nunca';
    criarRecorrencia(state, base, hojeStr);
    return;
  }
  // todos
  const novo = { ...(dadosRec || {}), ...pick(dadosPlantao, ['servicoId', 'periodo', 'duracao', 'inicio', 'fim', 'observacao']) };
  novo.valor = dadosPlantao.valorManual ? dadosPlantao.valor : null;
  for (const c of CAMPOS_REC) if (novo[c] !== undefined) rec[c] = novo[c];
  horarioDaSerie(state, rec);
  state.plantoes = state.plantoes.filter((x) => !(x.recorrenciaId === rec.id && x.data >= hojeStr && !preservar(x)));
  gerarOcorrencias(state, hojeStr);
}

function pick(o, campos) {
  const r = {};
  for (const c of campos) if (o[c] !== undefined) r[c] = o[c];
  return r;
}

export function excluirSerie(state, plantaoId, escopo) {
  const p = state.plantoes.find((x) => x.id === plantaoId);
  if (!p) return;
  const rec = state.recorrencias.find((r) => r.id === p.recorrenciaId);
  if (!rec || escopo === 'este') {
    if (rec) {
      rec.excecoes = [...new Set([...(rec.excecoes || []), p.dataOrigem || p.data])];
    }
    excluirPlantao(state, plantaoId);
    return;
  }
  if (escopo === 'proximos') {
    encerrarAntesDe(state, rec, p.dataOrigem || p.data);
    excluirPlantao(state, plantaoId);
    return;
  }
  // todos: apaga os agendados; realizados e pagos ficam no histórico como avulsos
  state.plantoes = state.plantoes.filter((x) => !(x.recorrenciaId === rec.id && x.status !== 'pago' && x.status !== 'realizado'));
  removerRecorrencia(state, rec.id);
}

export function pausarRecorrencia(state, recId, hojeStr = hoje()) {
  const rec = state.recorrencias.find((r) => r.id === recId);
  if (!rec) return;
  rec.ativa = false;
  state.plantoes = state.plantoes.filter((x) => !(x.recorrenciaId === rec.id && x.data >= hojeStr && !preservar(x)));
}

export function retomarRecorrencia(state, recId, hojeStr = hoje()) {
  const rec = state.recorrencias.find((r) => r.id === recId);
  if (!rec) return;
  rec.ativa = true;
  rec.retomadaEm = hojeStr;
  gerarOcorrencias(state, hojeStr);
}

export function encerrarRecorrencia(state, recId, hojeStr = hoje()) {
  const rec = state.recorrencias.find((r) => r.id === recId);
  if (!rec) return;
  encerrarAntesDe(state, rec, hojeStr);
}

// ---------- Serviços ----------

export function salvarServico(state, dados, opcoes = {}) {
  let s = state.servicos.find((x) => x.id === dados.id);
  if (s) Object.assign(s, dados);
  else {
    s = novoServico(dados);
    state.servicos.push(s);
  }
  if (opcoes.recalcular) recalcularServico(state, s.id);
  return s;
}

// Recalcula data de pagamento e valor sugerido dos plantões ainda não pagos.
export function recalcularServico(state, servicoId) {
  const s = servicoPorId(state, servicoId);
  const recebidos = new Set((state.pagamentos || []).map((r) => r.id));
  let n = 0;
  for (const p of state.plantoes) {
    if (p.servicoId !== servicoId || p.status === 'pago') continue;
    if (recebidos.has(`${p.servicoId}|${p.dataPagamento}`)) continue;
    p.dataPagamento = dataPagamento(p.data, s, state.feriadosExtras);
    if (!p.valorManual && p.status === 'agendado') p.valor = valorSugerido(s, p.periodo, p.data, p.inicio, p.fim, state.feriadosExtras, p.duracao);
    n++;
  }
  return n;
}

export function arquivarServico(state, id, arquivar = true) {
  const s = servicoPorId(state, id);
  if (s) s.ativo = !arquivar;
}

// ---------- Pagamentos ----------

// extra: { previsto, diferenca, motivo }. A diferença só é guardada se você escolheu registrá-la.
export function marcarRecebido(state, loteId, valorRecebido, dataRecebida = hoje(), extra = {}) {
  const [servicoId, data] = loteId.split('|');
  for (const p of state.plantoes) {
    if (p.servicoId === servicoId && p.dataPagamento === data && p.status !== 'cancelado' && p.status !== 'trocado' && !p.calote) p.status = 'pago';
  }
  state.pagamentos = state.pagamentos.filter((r) => r.id !== loteId);
  const reg = { id: loteId, servicoId, dataPrevista: data, valorRecebido: arred(valorRecebido), dataRecebida };
  if (Number.isFinite(Number(extra.previsto))) reg.previsto = arred(Number(extra.previsto));
  if (extra.registrarDiferenca && Number.isFinite(reg.previsto)) {
    reg.diferenca = arred(reg.valorRecebido - reg.previsto);
    const motivo = String(extra.motivo || '').trim();
    if (motivo) reg.motivo = motivo.slice(0, 120);
  }
  state.pagamentos.push(reg);
}

export function desmarcarRecebido(state, loteId, hojeStr = hoje()) {
  const [servicoId, data] = loteId.split('|');
  state.pagamentos = state.pagamentos.filter((r) => r.id !== loteId);
  for (const p of state.plantoes) {
    if (p.servicoId === servicoId && p.dataPagamento === data && p.status === 'pago') p.status = p.data < hojeStr ? 'realizado' : 'agendado';
  }
}

// ---------- Calote ----------
// Plantão trabalhado que não foi pago e que você dá como calote. Continua contando como
// trabalhado (produzido, horas, contagem), mas sai do "a receber" e dos vencidos.
// p.calote = { desde, obs?, grupoId? }. Um grupo (state.calotes) junta vários plantões
// com um título e uma observação em comum; a observação de cada plantão continua dele.

export function podeCalote(p, hojeStr = hoje()) {
  return !!p && contaNoTotal(p) && p.status !== 'pago' && p.data <= hojeStr;
}

function limparGruposCalote(state) {
  if (!Array.isArray(state.calotes) || !state.calotes.length) return;
  const usados = new Set(state.plantoes.filter((p) => p.calote && p.calote.grupoId).map((p) => p.calote.grupoId));
  state.calotes = state.calotes.filter((g) => usados.has(g.id));
}

// opcoes.obs: observação só deste(s) plantão(ões) (undefined mantém a que já tinha).
// opcoes.grupoId: grupo (null tira do grupo; undefined mantém). Devolve quantos foram marcados.
export function marcarCalote(state, ids, opcoes = {}, hojeStr = hoje()) {
  const alvo = new Set(ids);
  let n = 0;
  for (const p of state.plantoes) {
    if (!alvo.has(p.id) || !podeCalote(p, hojeStr)) continue;
    const antes = p.calote || {};
    const c = { desde: antes.desde || hojeStr };
    const obs = opcoes.obs !== undefined ? String(opcoes.obs || '').trim() : antes.obs;
    if (obs) c.obs = obs.slice(0, 300);
    const g = opcoes.grupoId !== undefined ? opcoes.grupoId : antes.grupoId;
    if (g) c.grupoId = g;
    p.calote = c;
    if (p.status === 'agendado') p.status = 'realizado';
    n++;
  }
  limparGruposCalote(state);
  return n;
}

export function tirarCalote(state, ids) {
  const alvo = new Set(ids);
  for (const p of state.plantoes) if (alvo.has(p.id)) delete p.calote;
  limparGruposCalote(state);
}

// Cria um grupo com os plantões escolhidos. Devolve o grupo, ou null se nenhum pôde entrar.
export function criarGrupoCalote(state, dados, ids, hojeStr = hoje()) {
  if (!Array.isArray(state.calotes)) state.calotes = [];
  const g = { id: novoId(), titulo: String(dados.titulo || '').trim().slice(0, 80) || 'Calote', obs: String(dados.obs || '').trim().slice(0, 1000), criadoEm: hojeStr };
  state.calotes.push(g);
  const n = marcarCalote(state, ids, { grupoId: g.id }, hojeStr);
  return n ? g : null;
}

export function salvarGrupoCalote(state, id, dados) {
  const g = (state.calotes || []).find((x) => x.id === id);
  if (!g) return null;
  if (dados.titulo !== undefined) g.titulo = String(dados.titulo || '').trim().slice(0, 80) || 'Calote';
  if (dados.obs !== undefined) g.obs = String(dados.obs || '').trim().slice(0, 1000);
  return g;
}

// Desfaz o grupo. tirarMarca: os plantões deixam de ser calote; senão ficam como calote avulso.
export function desfazerGrupoCalote(state, id, tirarMarca = false) {
  for (const p of state.plantoes) {
    if (!p.calote || p.calote.grupoId !== id) continue;
    if (tirarMarca) delete p.calote;
    else delete p.calote.grupoId;
  }
  state.calotes = (state.calotes || []).filter((g) => g.id !== id);
}

// ---------- Backup ----------

export function exportar(state) {
  return JSON.stringify({ app: 'app-plantoes', exportadoEm: new Date().toISOString(), ...state }, null, 2);
}

// Backup em arquivo de texto (.txt): um cabeçalho legível e, depois, os dados em JSON.
// O cabeçalho não tem chaves, para a importação achar o JSON do primeiro "{" ao último "}".
export function textoBackup(state, agora = new Date()) {
  const ativos = state.plantoes.filter(contaNoTotal).length;
  const [y, m, d] = hoje().split('-');
  const cab = [
    'BACKUP DO PLANTÃOZÃO',
    `Gerado em ${d}/${m}/${y} às ${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}.`,
    `${state.servicos.length} serviços, ${ativos} plantões, ${(state.recorrencias || []).length} plantões fixos e ${(state.pagamentos || []).length} recebimentos registrados.`,
    'Para restaurar: Ajustes > Backup > Importar backup, e escolha este arquivo (ou cole todo este texto).',
    'Não edite as linhas abaixo.',
    '',
  ].join('\n');
  return cab + exportar(state) + '\n';
}

export function validarBackup(txt) {
  let dados;
  try {
    const t = String(txt || '');
    const i = t.indexOf('{');
    const j = t.lastIndexOf('}');
    dados = JSON.parse(i >= 0 && j > i ? t.slice(i, j + 1) : t);
  } catch (e) {
    throw new Error('O arquivo não é um backup válido (JSON ilegível).');
  }
  if (!dados || !Array.isArray(dados.servicos) || !Array.isArray(dados.plantoes)) {
    throw new Error('O arquivo não parece um backup do Plantãozão.');
  }
  const base = estadoVazio();
  const st = {
    ...base,
    ...dados,
    ajustes: { ...base.ajustes, ...(dados.ajustes || {}) },
    recorrencias: dados.recorrencias || [],
    pagamentos: dados.pagamentos || [],
    calotes: dados.calotes || [],
    feriadosExtras: dados.feriadosExtras || [],
    iniciado: true,
  };
  delete st.app;
  delete st.exportadoEm;
  return migrar(st);
}

export function migrar(st) {
  if (!Array.isArray(st.calotes)) st.calotes = [];
  if ((Number(st.versao) || 1) < 2) converter6h(st);
  st.versao = VERSAO_DADOS;
  return st;
}

// Versão 2: plantão personalizado de exatamente 6 horas vira plantão de 6 horas do período
// em que começa, com o mesmo horário. Os não pagos sem valor digitado passam a valer metade do 12 h.
// Quando o plantão de 6 horas entrou no app (UTC). Usado para converter dados de aparelhos antigos.
export const CORTE_6H = Date.UTC(2026, 11, 26, 0, 30);

export function converter6h(st, filtro = null) {
  let n = 0;
  const ajustes = st.ajustes || {};
  const seis = (o) => o && o.periodo === 'pers' && o.inicio && o.fim && duracaoHoras(o.inicio, o.fim) === 6;
  for (const rec of st.recorrencias || []) {
    if (!seis(rec) || (filtro && !filtro(rec, 'recorrencias'))) continue;
    rec.periodo = faixaDoPlantao({ periodo: 'pers', inicio: rec.inicio }, ajustes);
    rec.duracao = 6;
  }
  for (const p of st.plantoes || []) {
    if (!seis(p) || (filtro && !filtro(p, 'plantoes'))) continue;
    p.periodo = faixaDoPlantao({ periodo: 'pers', inicio: p.inicio }, ajustes);
    p.duracao = 6;
    if (!p.valorManual && p.status !== 'pago') {
      const s = (st.servicos || []).find((x) => x.id === p.servicoId) || null;
      p.valor = valorSugerido(s, p.periodo, p.data, p.inicio, p.fim, st.feriadosExtras || [], 6);
    }
    n++;
  }
  return n;
}

// ---------- Dados de exemplo ----------

export function dadosExemplo(hojeStr = hoje()) {
  const st = estadoVazio();
  st.iniciado = true;
  st.exemplo = true;
  const hsp = salvarServico(st, {
    nome: 'Hospital Aurora', sigla: 'AUR', cor: '#00E5FF', cidade: 'São Paulo/SP', tipoPagamento: 'PJ',
    valores: { dia: 1400, noite: 1500, h24: 2900, hora: 116.67, adicional: 0 },
    regra: { tipo: 'diaFixo', dia: 10, meses: 2, fecha: 25, dias: 30, diaSemana: 5 }, ajuste: 'adiar',
  });
  const stp = salvarServico(st, {
    nome: 'Santa Clara', sigla: 'SCL', cor: '#FFB300', cidade: 'Campinas/SP', tipoPagamento: 'Cooperativa',
    valores: { dia: 1200, noite: 1300, h24: 2500, hora: 100, adicional: 0 }, descontoPct: 10,
    regra: { tipo: 'fechamento', dia: 15, meses: 2, fecha: 25, dias: 30, diaSemana: 5 }, ajuste: 'adiar',
  });
  const prt = salvarServico(st, {
    nome: 'Vale Verde', sigla: 'VVD', cor: '#FF4FD8', cidade: '', tipoPagamento: 'Dividendos',
    valores: { dia: 1500, noite: 1600, h24: 3000, hora: 125, adicional: 0 },
    regra: { tipo: 'nDias', dia: 10, meses: 2, fecha: 25, dias: 30, diaSemana: 5 }, ajuste: 'adiar',
  });
  const { y, m } = parseData(hojeStr);
  const ini2 = dataNoMes(y, m - 2, 1);
  // Plantão fixo: toda terça à noite no Hospital Aurora
  criarRecorrencia(st, { servicoId: hsp.id, periodo: 'noite', padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: ini2 }, hojeStr);
  // Avulsos nos últimos meses e no mês atual
  const avulsos = [
    [-2, 7, stp, '24h'], [-2, 14, prt, 'noite'], [-2, 21, stp, 'dia'], [-2, 28, prt, 'noite'],
    [-1, 5, stp, 'dia'], [-1, 12, prt, 'noite'], [-1, 18, stp, '24h'], [-1, 26, prt, 'noite'], [-1, 28, stp, 'dia'],
    [0, 3, stp, 'dia'], [0, 6, prt, 'noite'], [0, 13, stp, '24h'], [0, 19, prt, 'noite'], [0, 26, stp, 'dia'], [0, 27, hsp, 'dia'],
    [1, 4, prt, 'noite'], [1, 10, stp, 'dia'],
  ];
  for (const [dm, d, s, per] of avulsos) {
    salvarPlantao(st, { servicoId: s.id, data: dataNoMes(y, m + dm, d), periodo: per });
  }
  // Plantões passados viram "realizado"; pagamentos antigos, recebidos (deixa um vencido).
  for (const p of st.plantoes) if (p.data < hojeStr) p.status = 'realizado';
  const lotesPassados = new Map();
  for (const p of st.plantoes) {
    if (p.dataPagamento < hojeStr) {
      const id = `${p.servicoId}|${p.dataPagamento}`;
      lotesPassados.set(id, (lotesPassados.get(id) || 0) + p.valor);
    }
  }
  const ids = [...lotesPassados.keys()].sort((a, b) => (a.split('|')[1] < b.split('|')[1] ? -1 : 1));
  const deixarVencido = ids.reverse().find((id) => id.startsWith(prt.id));
  for (const [id, v] of lotesPassados) if (id !== deixarVencido) marcarRecebido(st, id, v, id.split('|')[1]);
  st.ajustes.ultimoServico = hsp.id;
  return st;
}

// ---------- Persistência ----------

// Lê o que está gravado. Devolve { st, cru }: st já convertido; cru como estava (para a sincronia
// saber o que a conversão mudou).
function ler() {
  try {
    const txt = globalThis.localStorage && globalThis.localStorage.getItem(CHAVE);
    if (!txt) return null;
    const st = JSON.parse(txt);
    const base = estadoVazio();
    const cru = { ...base, ...st, ajustes: { ...base.ajustes, ...(st.ajustes || {}) } };
    const antes = (Number(cru.versao) || 1) < VERSAO_DADOS;
    return { st: migrar(cru), antes };
  } catch (e) {
    return null;
  }
}

function lerMeta() {
  try {
    const txt = globalThis.localStorage && globalThis.localStorage.getItem(CHAVE + ':sync');
    const m = txt ? JSON.parse(txt) : null;
    return m && m.t && m.apagados ? m : null;
  } catch (e) {
    return null;
  }
}

export const store = {
  state: estadoVazio(),
  ouvintes: new Set(),
  semArmazenamento: false,
  // Sincronização: quando cada parte dos dados mudou pela última vez (ver sincronia.js).
  meta: metaVazia(),
  antes: null,
  aoGravar: null,

  carregar() {
    const lido = ler();
    if (lido) this.state = lido.st;
    try {
      globalThis.localStorage.setItem(CHAVE + ':teste', '1');
      globalThis.localStorage.removeItem(CHAVE + ':teste');
    } catch (e) {
      this.semArmazenamento = true;
    }
    // Sem registro anterior, o que já está no aparelho conta como alterado no momento 0.
    this.meta = lerMeta() || metaVazia();
    // A conversão de versão dá o mesmo resultado em todo aparelho, então não ganha carimbo novo:
    // assim não passa por cima de uma edição mais nova feita em outro aparelho.
    this.antes = unidades(this.state);
    if (lido && lido.antes) this.gravar(false);
    if (this.state.iniciado && gerarOcorrencias(this.state)) this.gravar();
    return this.state;
  },

  gravar(carimbo = true) {
    try {
      globalThis.localStorage.setItem(CHAVE, JSON.stringify(this.state));
    } catch (e) {
      this.semArmazenamento = true;
    }
    const depois = unidades(this.state);
    if (carimbo && this.antes) carimbar(this.meta, this.antes, depois, Date.now());
    this.antes = depois;
    this.gravarMeta();
    if (carimbo && typeof this.aoGravar === 'function') this.aoGravar();
  },

  gravarMeta() {
    try {
      globalThis.localStorage.setItem(CHAVE + ':sync', JSON.stringify(this.meta));
    } catch (e) {
      /* sem armazenamento */
    }
  },

  // Recebe o documento já juntado com a nuvem: troca o estado sem marcar nada como alterado agora.
  aplicarDocumento(doc) {
    const base = estadoVazio();
    const st = migrar(montar(doc, base, this.state));
    // Personalizado de 6 h gravado antes do plantão de 6 h existir (por um aparelho com a versão
    // antiga) vira plantão de 6 h aqui também, sem carimbo. Os criados depois ficam como estão.
    converter6h(st, (o, col) => ((doc[`c:${col}:${o.id}`] || {}).t || 0) < CORTE_6H);
    this.state = st;
    this.meta = metaDoDocumento(doc);
    this.antes = unidades(st);
    this.gravar(false);
    // Dias novos de plantões fixos entram como alteração deste aparelho.
    if (st.iniciado && gerarOcorrencias(st)) this.gravar();
    for (const f of this.ouvintes) f();
  },

  // Aplica uma mudança, grava e redesenha.
  mudar(fn) {
    const r = fn(this.state);
    this.gravar();
    for (const f of this.ouvintes) f();
    return r;
  },

  // Cópia do estado, para o DESFAZER de uma ação que mexe em mais de um plantão.
  foto() {
    return JSON.stringify(this.state);
  },

  voltar(foto) {
    this.substituir(JSON.parse(foto));
  },

  substituir(novo) {
    this.state = novo;
    gerarOcorrencias(this.state);
    this.gravar();
    for (const f of this.ouvintes) f();
  },
};

export { chaveMes };
