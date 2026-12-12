// Plantões recorrentes: calcula as datas em que um plantão fixo acontece.
// Funções puras, testadas em tests/.

import { parseData, ymd, diasNoMes, somaDias, diaSemana, inicioSemana, difDias, dataNoMes, dataBR, SEMANA } from './util.js';

// Estrutura de uma recorrência (campos usados aqui):
// padrao: 'semanal' | 'ciclo' | 'mensal'
// intervalo: semanas entre repetições (semanal)
// diasSemana: [0..6] (semanal)
// cicloDias: N (ciclo: a cada N dias)
// mensalModo: 'dia' | 'posicao'; diaMes: 1..31; ordem: 1..4 ou 5 (= último); diaSemanaMes: 0..6
// dataInicio, terminoTipo: 'nunca' | 'data' | 'ocorrencias', dataFim, ocorrencias

function nEsimoDiaSemana(y, m, ordem, dw) {
  if (ordem >= 5) {
    // último
    const ult = ymd(y, m, diasNoMes(y, m));
    const dif = (diaSemana(ult) - dw + 7) % 7;
    return somaDias(ult, -dif);
  }
  const prim = ymd(y, m, 1);
  const dif = (dw - diaSemana(prim) + 7) % 7;
  return somaDias(prim, dif + 7 * (ordem - 1));
}

// Todas as datas da recorrência de dataInicio até 'ate' (inclusive),
// respeitando o término. Exceções NÃO são retiradas aqui.
export function datasDaRecorrencia(rec, ate) {
  const out = [];
  if (!rec || !rec.dataInicio) return out;
  let limite = ate;
  if (rec.terminoTipo === 'data' && rec.dataFim && rec.dataFim < limite) limite = rec.dataFim;
  const maxN = rec.terminoTipo === 'ocorrencias' ? Math.max(1, Number(rec.ocorrencias) || 1) : Infinity;
  const ini = rec.dataInicio;
  if (ini > limite) return out;

  const push = (d) => {
    if (d >= ini && d <= limite && out.length < maxN) out.push(d);
  };

  if (rec.padrao === 'ciclo') {
    const passo = Math.max(1, Number(rec.cicloDias) || 1);
    for (let d = ini; d <= limite && out.length < maxN; d = somaDias(d, passo)) push(d);
  } else if (rec.padrao === 'mensal') {
    let { y, m } = parseData(ini);
    for (let i = 0; i < 1200 && out.length < maxN; i++) {
      const d = rec.mensalModo === 'posicao'
        ? nEsimoDiaSemana(y, m, Number(rec.ordem) || 1, Number(rec.diaSemanaMes) || 0)
        : dataNoMes(y, m, Number(rec.diaMes) || 1);
      if (d > limite) break;
      push(d);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
  } else {
    // semanal
    const dias = (rec.diasSemana && rec.diasSemana.length ? rec.diasSemana : [diaSemana(ini)]).map(Number);
    const intervalo = Math.max(1, Number(rec.intervalo) || 1);
    const semana0 = inicioSemana(ini, 0);
    for (let s = semana0; s <= limite && out.length < maxN; s = somaDias(s, 7 * intervalo)) {
      for (let dw = 0; dw < 7; dw++) {
        if (dias.includes(dw)) push(somaDias(s, dw));
      }
    }
  }
  return out;
}

const ORDINAIS = ['', '1º', '2º', '3º', '4º', 'último'];

export function descreverRecorrencia(rec) {
  if (!rec) return '';
  let txt;
  if (rec.padrao === 'ciclo') {
    const n = Number(rec.cicloDias) || 1;
    txt = `A cada ${n} ${n === 1 ? 'dia' : 'dias'}`;
    const escalas = { 2: '12x36', 3: '24x48', 4: '24x72' };
    if (escalas[n]) txt += ` (escala ${escalas[n]})`;
  } else if (rec.padrao === 'mensal') {
    if (rec.mensalModo === 'posicao') {
      const o = Number(rec.ordem) || 1;
      const dw = Number(rec.diaSemanaMes) || 0;
      const fem = dw >= 1 && dw <= 5;
      const ord = o >= 5 ? (fem ? 'última' : 'último') : ORDINAIS[o].replace('º', fem ? 'ª' : 'º');
      txt = `Todo mês, ${fem ? 'na' : 'no'} ${ord} ${SEMANA[dw]}${fem ? '-feira' : ''}`;
    } else {
      txt = `Todo dia ${Number(rec.diaMes) || 1} do mês`;
    }
  } else {
    const dias = (rec.diasSemana || []).slice().sort((a, b) => a - b);
    const nomes = dias.map((d) => SEMANA[d]);
    const lista = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : (nomes[0] || '');
    const intervalo = Number(rec.intervalo) || 1;
    const toda = dias.length === 1 && (dias[0] === 0 || dias[0] === 6) ? 'Todo' : 'Toda';
    txt = intervalo === 1 ? `${toda} ${lista}` : `${toda} ${lista}, a cada ${intervalo} semanas`;
  }
  return txt;
}

export function descreverTermino(rec) {
  if (rec.terminoTipo === 'data' && rec.dataFim) return `até ${dataBR(rec.dataFim)}`;
  if (rec.terminoTipo === 'ocorrencias') return `${rec.ocorrencias} ocorrências`;
  return 'sem data de fim';
}

export { difDias };
