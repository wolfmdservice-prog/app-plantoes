// Regras de pagamento: a partir da data do plantão e da regra do serviço,
// calcula a data prevista de pagamento. Funções puras, testadas em tests/.

import { parseData, dataNoMes, somaDias, diaSemana, inicioSemana, dataBR } from './util.js';
import { ehDiaUtil } from './feriados.js';

export const TIPOS_REGRA = [
  { id: 'diaFixo', titulo: 'Dia fixo do mês seguinte' },
  { id: 'nMeses', titulo: 'Dia fixo, N meses depois' },
  { id: 'fechamento', titulo: 'Fechamento + dia fixo' },
  { id: 'nDias', titulo: 'N dias após o plantão' },
  { id: 'semanal', titulo: 'Semanal' },
];

export const AJUSTES = [
  { id: 'manter', nome: 'Manter' },
  { id: 'antecipar', nome: 'Antecipar' },
  { id: 'adiar', nome: 'Adiar' },
];

export const REGRA_PADRAO = { tipo: 'diaFixo', dia: 10, meses: 2, fecha: 25, dias: 30, diaSemana: 5 };

// Data bruta, sem ajuste de dia útil.
export function dataPelaRegra(dataPlantao, regra) {
  const r = { ...REGRA_PADRAO, ...(regra || {}) };
  const { y, m, d } = parseData(dataPlantao);
  switch (r.tipo) {
    case 'diaFixo':
      return dataNoMes(y, m + 1, r.dia);
    case 'nMeses':
      return dataNoMes(y, m + Math.max(0, Number(r.meses) || 0), r.dia);
    case 'fechamento': {
      // Plantões até o dia de fechamento entram no ciclo do mês; depois dele, no ciclo seguinte.
      const mesFechamento = d <= r.fecha ? m : m + 1;
      return dataNoMes(y, mesFechamento + 1, r.dia);
    }
    case 'nDias':
      return somaDias(dataPlantao, Number(r.dias) || 0);
    case 'semanal': {
      // Dia da semana escolhido, na semana seguinte (semana de domingo a sábado).
      const proxSemana = somaDias(inicioSemana(dataPlantao, 0), 7);
      return somaDias(proxSemana, Number(r.diaSemana) || 0);
    }
    default:
      return dataNoMes(y, m + 1, 10);
  }
}

export function ajustarDiaUtil(data, ajuste, feriadosExtras = []) {
  if (!ajuste || ajuste === 'manter') return data;
  const passo = ajuste === 'antecipar' ? -1 : 1;
  let x = data;
  for (let i = 0; i < 15 && !ehDiaUtil(x, feriadosExtras); i++) x = somaDias(x, passo);
  return x;
}

export function dataPagamento(dataPlantao, servico, feriadosExtras = []) {
  if (!servico) return dataPlantao;
  const bruta = dataPelaRegra(dataPlantao, servico.regra);
  return ajustarDiaUtil(bruta, servico.ajuste || 'manter', feriadosExtras);
}

const NOMES_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

// Texto curto que descreve a regra, para cartões e formulários.
export function descreverRegra(regra) {
  const r = { ...REGRA_PADRAO, ...(regra || {}) };
  switch (r.tipo) {
    case 'diaFixo':
      return `Paga dia ${r.dia} do mês seguinte`;
    case 'nMeses':
      return `Paga dia ${r.dia}, ${r.meses} ${Number(r.meses) === 1 ? 'mês' : 'meses'} depois`;
    case 'fechamento':
      return `Fecha dia ${r.fecha}, paga dia ${r.dia}`;
    case 'nDias':
      return `Paga ${r.dias} dias após o plantão`;
    case 'semanal':
      return `Paga ${r.diaSemana === 6 || r.diaSemana === 0 ? 'no' : 'na'} ${NOMES_SEMANA[r.diaSemana]} da semana seguinte`;
    default:
      return '';
  }
}

export function exemploRegra(dataPlantao, servico, feriadosExtras = []) {
  return `${dataBR(dataPlantao).slice(0, 5)} → ${dataBR(dataPagamento(dataPlantao, servico, feriadosExtras))}`;
}

export { diaSemana };
