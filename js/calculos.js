// Cálculos do app: horas, valores, lotes de pagamento e resumos do mês.
// Funções puras sobre o estado; testadas em tests/.

import { duracaoHoras, minutos, chaveMes, somaMesChave, arred, somaHoras } from './util.js';
import { ehFimDeSemanaOuFeriado } from './feriados.js';

export const STATUS = [
  { id: 'agendado', nome: 'Agendado' },
  { id: 'realizado', nome: 'Realizado' },
  { id: 'pago', nome: 'Pago' },
  { id: 'cancelado', nome: 'Cancelado' },
  { id: 'trocado', nome: 'Trocado' },
];

export const PERIODOS = [
  { id: 'dia', nome: 'Dia', rotulo: 'DIA' },
  { id: 'noite', nome: 'Noite', rotulo: 'NOITE' },
  { id: '24h', nome: '24 horas', rotulo: '24H' },
  { id: 'pers', nome: 'Personalizado', rotulo: 'PERS.' },
];

export function horariosPadrao(ajustes = {}) {
  const dia = ajustes.diaInicio || '07:00';
  const noite = ajustes.noiteInicio || '19:00';
  return {
    dia: { inicio: dia, fim: noite },
    noite: { inicio: noite, fim: dia },
    '24h': { inicio: dia, fim: dia },
  };
}

// Plantão de 6 horas: dia ou noite com duracao 6. Vale metade do de 12 h e não vira 24h.
export function eh6h(p) {
  return !!p && Number(p.duracao) === 6 && (p.periodo === 'dia' || p.periodo === 'noite');
}

export function horarioDoPeriodo(periodo, ajustes, duracao) {
  const h = horariosPadrao(ajustes);
  const base = h[periodo] || h.dia;
  if (Number(duracao) === 6 && (periodo === 'dia' || periodo === 'noite')) return { inicio: base.inicio, fim: somaHoras(base.inicio, 6) };
  return base;
}

// Nome curto do período para listas: 'dia', 'noite 6h', '24h', 'personalizado'.
export function nomePeriodo(p) {
  if (p.periodo === '24h') return '24h';
  if (p.periodo === 'dia' || p.periodo === 'noite') return eh6h(p) ? `${p.periodo} 6h` : p.periodo;
  return 'personalizado';
}

// Contagem em plantões inteiros: 12 h = 1 plantão, 24 h = 2. Sem frações; um plantão curto conta 1.
export function plantoesEquivalentes(p) {
  return Math.max(1, Math.round(horasDoPlantao(p) / 12));
}

export function contarPlantoes(lista) {
  return lista.reduce((t, p) => t + plantoesEquivalentes(p), 0);
}

export function horasDoPlantao(p) {
  if (p.periodo === '24h') return 24;
  if (eh6h(p)) return 6;
  if (p.inicio && p.fim) return duracaoHoras(p.inicio, p.fim);
  return 12;
}

// Em qual faixa do calendário o plantão aparece.
export function faixaDoPlantao(p, ajustes = {}) {
  if (p.periodo === 'dia' || p.periodo === 'noite' || p.periodo === '24h') return p.periodo;
  const h = horariosPadrao(ajustes);
  const ini = minutos(p.inicio || '07:00');
  const dIni = minutos(h.dia.inicio);
  const nIni = minutos(h.noite.inicio);
  return ini >= dIni && ini < nIni ? 'dia' : 'noite';
}

export function valorSugerido(servico, periodo, data, inicio, fim, feriadosExtras = [], duracao = null) {
  if (!servico) return 0;
  const v = servico.valores || {};
  let base;
  if (periodo === 'dia') base = Number(v.dia) || 0;
  else if (periodo === 'noite') base = Number(v.noite) || 0;
  else if (periodo === '24h') base = Number(v.h24) || (Number(v.dia) || 0) + (Number(v.noite) || 0);
  else base = (Number(v.hora) || 0) * duracaoHoras(inicio || '07:00', fim || '19:00');
  if (data && Number(v.adicional) && ehFimDeSemanaOuFeriado(data, feriadosExtras)) base += Number(v.adicional);
  // Plantão de 6 horas: sempre metade do plantão de 12 h do mesmo período.
  if (Number(duracao) === 6 && (periodo === 'dia' || periodo === 'noite')) base /= 2;
  return arred(base);
}

export function liquido(valor, servico) {
  const pct = Number(servico && servico.descontoPct) || 0;
  return arred((Number(valor) || 0) * (1 - pct / 100));
}

export function contaNoTotal(p) {
  return p.status !== 'cancelado' && p.status !== 'trocado';
}

export function mapaServicos(state) {
  const m = new Map();
  for (const s of state.servicos) m.set(s.id, s);
  return m;
}

// Lotes de pagamento: plantões do mesmo serviço com a mesma data prevista.
export function lotes(state, hojeStr) {
  const servs = mapaServicos(state);
  const registros = new Map((state.pagamentos || []).map((r) => [r.id, r]));
  const grupos = new Map();
  for (const p of state.plantoes) {
    if (!contaNoTotal(p) || !p.dataPagamento || p.calote) continue;
    const id = `${p.servicoId}|${p.dataPagamento}`;
    if (!grupos.has(id)) grupos.set(id, { id, servicoId: p.servicoId, data: p.dataPagamento, plantoes: [] });
    grupos.get(id).plantoes.push(p);
  }
  const out = [];
  for (const g of grupos.values()) {
    const s = servs.get(g.servicoId);
    const reg = registros.get(g.id);
    let bruto = 0, liq = 0, pagoB = 0, pagoL = 0;
    for (const p of g.plantoes) {
      const b = Number(p.valor) || 0;
      const l = liquido(b, s);
      bruto += b; liq += l;
      if (p.status === 'pago' || reg) { pagoB += b; pagoL += l; }
    }
    const previstoBruto = arred(bruto), previstoLiquido = arred(liq);
    // Recebido: vale o valor que caiu na conta, não o previsto.
    const valorReal = reg && Number.isFinite(Number(reg.valorRecebido)) ? arred(Number(reg.valorRecebido)) : null;
    if (valorReal !== null) { bruto = liq = pagoB = pagoL = valorReal; }
    const recebido = !!reg || g.plantoes.every((p) => p.status === 'pago');
    const parcial = !recebido && pagoB > 0;
    const vencido = !recebido && g.data < hojeStr;
    g.plantoes.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
    out.push({
      ...g,
      bruto: arred(bruto),
      liquido: arred(liq),
      pagoBruto: arred(pagoB),
      pagoLiquido: arred(pagoL),
      previstoBruto,
      previstoLiquido,
      recebido,
      parcial,
      vencido,
      registro: reg || null,
    });
  }
  out.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.servicoId < b.servicoId ? -1 : 1));
  return out;
}

// Resumo de um mês ('AAAA-MM'). modo: 'bruto' | 'liquido'
export function resumoMes(state, chave, hojeStr, modo = 'bruto') {
  const servs = mapaServicos(state);
  const L = lotes(state, hojeStr).filter((l) => chaveMes(l.data) === chave);
  const campo = modo === 'liquido' ? 'liquido' : 'bruto';
  const campoPago = modo === 'liquido' ? 'pagoLiquido' : 'pagoBruto';
  let total = 0, recebido = 0, vencido = 0, previsto = 0;
  for (const l of L) {
    total += l[campo];
    recebido += l[campoPago];
    const falta = l[campo] - l[campoPago];
    if (l.vencido) vencido += falta; else previsto += falta;
  }
  const doMes = state.plantoes.filter((p) => contaNoTotal(p) && chaveMes(p.data) === chave);
  const porServico = new Map();
  let produzido = 0, horas = 0;
  for (const p of doMes) {
    const s = servs.get(p.servicoId);
    const v = modo === 'liquido' ? liquido(p.valor, s) : Number(p.valor) || 0;
    const h = horasDoPlantao(p);
    produzido += v; horas += h;
    if (!porServico.has(p.servicoId)) porServico.set(p.servicoId, { servicoId: p.servicoId, plantoes: 0, horas: 0, valor: 0 });
    const r = porServico.get(p.servicoId);
    r.plantoes += plantoesEquivalentes(p); r.horas += h; r.valor += v;
  }
  const cal = doMes.filter((p) => p.calote);
  return {
    chave,
    calote: { valor: arred(cal.reduce((t, p) => t + (modo === 'liquido' ? liquido(p.valor, servs.get(p.servicoId)) : Number(p.valor) || 0), 0)), plantoes: contarPlantoes(cal) },
    lotes: L,
    aReceber: { total: arred(total), recebido: arred(recebido), vencido: arred(vencido), previsto: arred(previsto) },
    produzido: arred(produzido),
    plantoes: contarPlantoes(doMes),
    horas: arred(horas),
    porServico: [...porServico.values()].map((r) => ({ ...r, valor: arred(r.valor), horas: arred(r.horas) })),
  };
}

export function pendencias(state, hojeStr) {
  return lotes(state, hojeStr).filter((l) => l.vencido);
}

export function projecao(state, chaveInicial, n, hojeStr, modo = 'bruto') {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = somaMesChave(chaveInicial, i);
    out.push({ chave: c, total: resumoMes(state, c, hojeStr, modo).aReceber.total });
  }
  return out;
}

// Plantões do mesmo dia e mesmo período (aviso de conflito).
// Minuto de início contado a partir da meia-noite do dia do plantão: um plantão da faixa da noite que
// começa antes do início do dia (ex.: 01:00) acontece na madrugada seguinte.
export function inicioNoDia(p, ajustes = {}) {
  const m = minutos(p.inicio || '07:00');
  if (p.periodo === '24h') return m;
  const dIni = minutos(horariosPadrao(ajustes).dia.inicio);
  return faixaDoPlantao(p, ajustes) === 'noite' && m < dIni ? m + 1440 : m;
}

function cruzam(a, b, ajustes) {
  const ia = inicioNoDia(a, ajustes), ib = inicioNoDia(b, ajustes);
  const fa = ia + horasDoPlantao(a) * 60, fb = ib + horasDoPlantao(b) * 60;
  return ia < fb && ib < fa;
}

export function conflitos(state, p, ajustes) {
  const faixa = faixaDoPlantao(p, ajustes);
  return state.plantoes.filter((o) => {
    if (o.id === p.id || o.data !== p.data || !contaNoTotal(o)) return false;
    const f = faixaDoPlantao(o, ajustes);
    if (!(f === faixa || f === '24h' || faixa === '24h')) return false;
    if ((eh6h(p) || eh6h(o)) && p.inicio && o.inicio && f === faixa) return cruzam(p, o, ajustes);
    return true;
  });
}

// Total de um ano ('AAAA') por serviço, para o imposto de renda.
// produzido: plantões trabalhados no ano. recebido: lotes marcados como recebidos com data
// de recebimento no ano (usa o valor que caiu na conta, quando registrado). aReceber: lotes
// ainda não recebidos com data prevista no ano.
export function totalAno(state, ano, hojeStr, modo = 'bruto') {
  const servs = mapaServicos(state);
  const anoStr = String(ano);
  const porServico = new Map();
  const linha = (id) => {
    if (!porServico.has(id)) porServico.set(id, { servicoId: id, plantoes: 0, horas: 0, produzido: 0, recebido: 0, aReceber: 0, calote: 0 });
    return porServico.get(id);
  };
  for (const p of state.plantoes) {
    if (!contaNoTotal(p) || !p.data.startsWith(anoStr)) continue;
    const r = linha(p.servicoId);
    const s = servs.get(p.servicoId);
    r.plantoes += plantoesEquivalentes(p);
    r.horas += horasDoPlantao(p);
    const v = modo === 'liquido' ? liquido(p.valor, s) : Number(p.valor) || 0;
    r.produzido += v;
    if (p.calote) r.calote += v;
  }
  for (const l of lotes(state, hojeStr)) {
    const v = modo === 'liquido' ? l.liquido : l.bruto;
    if (l.recebido) {
      const dataRec = (l.registro && l.registro.dataRecebida) || l.data;
      if (!dataRec.startsWith(anoStr)) continue;
      linha(l.servicoId).recebido += v; // já é o valor recebido quando há registro
    } else if (l.data.startsWith(anoStr)) {
      const falta = v - (modo === 'liquido' ? l.pagoLiquido : l.pagoBruto);
      const r = linha(l.servicoId);
      r.aReceber += falta;
      if (l.parcial) r.recebido += v - falta;
    }
  }
  const linhas = [...porServico.values()].map((r) => ({
    ...r, horas: arred(r.horas), produzido: arred(r.produzido), recebido: arred(r.recebido), aReceber: arred(r.aReceber), calote: arred(r.calote),
  })).sort((a, b) => b.produzido + b.recebido - (a.produzido + a.recebido));
  const soma = (c) => arred(linhas.reduce((t, r) => t + r[c], 0));
  // Mesmo total agrupado pelo tipo de pagamento (PJ, Dividendos, Cooperativa...), útil na declaração.
  const tipos = new Map();
  for (const r of linhas) {
    const t = (servs.get(r.servicoId) || {}).tipoPagamento || 'Outro';
    if (!tipos.has(t)) tipos.set(t, { tipo: t, produzido: 0, recebido: 0, aReceber: 0 });
    const x = tipos.get(t);
    x.produzido += r.produzido; x.recebido += r.recebido; x.aReceber += r.aReceber;
  }
  const porTipo = [...tipos.values()].map((x) => ({ ...x, produzido: arred(x.produzido), recebido: arred(x.recebido), aReceber: arred(x.aReceber) }))
    .sort((a, b) => b.recebido + b.produzido - (a.recebido + a.produzido));
  return {
    ano: Number(ano), linhas, porTipo,
    total: { plantoes: linhas.reduce((t, r) => t + r.plantoes, 0), horas: soma('horas'), produzido: soma('produzido'), recebido: soma('recebido'), aReceber: soma('aReceber'), calote: soma('calote') },
  };
}

// Calotes: grupos (com seus plantões) e plantões avulsos, do mais recente para o mais antigo.
export function resumoCalotes(state, modo = 'bruto') {
  const servs = mapaServicos(state);
  const val = (p) => (modo === 'liquido' ? liquido(p.valor, servs.get(p.servicoId)) : Number(p.valor) || 0);
  const todos = state.plantoes.filter((p) => p.calote && contaNoTotal(p)).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  const grupos = (state.calotes || []).map((g) => {
    const ps = todos.filter((p) => p.calote.grupoId === g.id);
    return { ...g, plantoes: ps, valor: arred(ps.reduce((t, p) => t + val(p), 0)), qtd: contarPlantoes(ps) };
  }).filter((g) => g.plantoes.length).sort((a, b) => (a.plantoes[0].data < b.plantoes[0].data ? 1 : -1));
  const ids = new Set(grupos.map((g) => g.id));
  const avulsos = todos.filter((p) => !p.calote.grupoId || !ids.has(p.calote.grupoId));
  return { grupos, avulsos, valor: arred(todos.reduce((t, p) => t + val(p), 0)), qtd: contarPlantoes(todos), total: todos.length };
}
