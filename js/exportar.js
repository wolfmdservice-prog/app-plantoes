// Exportações: agenda (.ics, para o Google Agenda) e relatório do mês (.csv, para planilha).

import { mapaServicos, contaNoTotal, horasDoPlantao, liquido, resumoMes, STATUS, PERIODOS, contarPlantoes, eh6h, inicioNoDia } from './calculos.js';
import { somaDias, diaSemana, SEMANA_CURTA, dataBR, MESES } from './util.js';
import { nomeTipoPagamento } from './store.js';

const NOME_STATUS = Object.fromEntries(STATUS.map((s) => [s.id, s.nome]));
const NOME_PERIODO = { dia: 'Dia', noite: 'Noite', '24h': '24h', pers: 'Personalizado' };
for (const p of PERIODOS) if (!NOME_PERIODO[p.id]) NOME_PERIODO[p.id] = p.nome;

// ---------- Agenda (.ics) ----------

function textoICS(v) {
  return String(v ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

// Quebra linhas longas (máximo 75 caracteres), como pede o formato.
function dobrar(linha) {
  const partes = [];
  let resto = linha;
  while (resto.length > 74) {
    partes.push(resto.slice(0, 74));
    resto = ' ' + resto.slice(74);
  }
  partes.push(resto);
  return partes.join('\r\n');
}

function dataHora(data, hhmm) {
  return `${data.replace(/-/g, '')}T${hhmm.replace(':', '')}00`;
}

function carimboUTC(d = new Date()) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function brl(v) {
  return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// opcoes.desde: 'AAAA-MM-DD' para exportar só a partir dessa data (inclusive).
export function gerarICS(state, opcoes = {}) {
  const servs = mapaServicos(state);
  const agora = carimboUTC();
  const lista = state.plantoes
    .filter((p) => contaNoTotal(p) && (!opcoes.desde || p.data >= opcoes.desde))
    .sort((a, b) => (a.data + (a.inicio || '') < b.data + (b.inicio || '') ? -1 : 1));
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//App de Plantoes//versao 1//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Plantões',
  ];
  for (const p of lista) {
    const s = servs.get(p.servicoId) || {};
    const inicio = p.inicio || '07:00';
    const fim = p.fim || '19:00';
    // Noite de 6 h que começa depois da meia-noite: acontece na madrugada do dia seguinte.
    const madrugada = eh6h(p) && inicioNoDia(p, state.ajustes) >= 1440;
    const dataIni = madrugada ? somaDias(p.data, 1) : p.data;
    const passa = p.periodo === '24h' || fim <= inicio;
    const dataFim = passa ? somaDias(dataIni, 1) : dataIni;
    const local = [s.nome, s.endereco, s.cidade].filter(Boolean).join(', ');
    const desc = [
      `Valor: ${brl(p.valor)}`,
      p.dataPagamento ? `Pagamento previsto: ${dataBR(p.dataPagamento)}` : '',
      `Status: ${NOME_STATUS[p.status] || p.status}`,
      p.observacao ? `Obs.: ${p.observacao}` : '',
    ].filter(Boolean).join('\n');
    linhas.push(
      'BEGIN:VEVENT',
      `UID:${p.id}@app-plantoes`,
      `DTSTAMP:${agora}`,
      `DTSTART:${dataHora(dataIni, inicio)}`,
      `DTEND:${dataHora(dataFim, fim)}`,
      `SUMMARY:${textoICS(`Plantão ${s.sigla || ''} · ${NOME_PERIODO[p.periodo] || p.periodo}${eh6h(p) ? ' 6h' : ''}`.replace('  ', ' '))}`,
      local ? `LOCATION:${textoICS(local)}` : '',
      `DESCRIPTION:${textoICS(desc)}`,
      'END:VEVENT',
    );
  }
  linhas.push('END:VCALENDAR');
  return { texto: linhas.filter(Boolean).map(dobrar).join('\r\n') + '\r\n', quantidade: lista.length };
}

// ---------- Relatório do mês (.csv) ----------

function celula(v) {
  const t = String(v ?? '');
  return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

function numero(v, casas = 2) {
  return (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: false });
}

// Separador ';' e vírgula decimal, como o Excel em português espera. Começa com BOM para manter os acentos.
export function relatorioMesCSV(state, chave, hojeStr) {
  const servs = mapaServicos(state);
  const [y, m] = chave.split('-').map(Number);
  const rB = resumoMes(state, chave, hojeStr, 'bruto');
  const rL = resumoMes(state, chave, hojeStr, 'liquido');
  const L = [];
  const linha = (...c) => L.push(c.map(celula).join(';'));

  linha(`Relatório de plantões · ${MESES[m - 1]} de ${y}`);
  linha('');
  linha('PLANTÕES DO MÊS');
  linha('Data', 'Dia', 'Serviço', 'Sigla', 'Tipo de pagamento', 'Período', 'Início', 'Fim', 'Horas', 'Status', 'Trocado com', 'Valor bruto', 'Valor líquido', 'Pagamento previsto', 'Observação', 'Calote', 'Observação do calote');
  const doMes = state.plantoes.filter((p) => p.data.startsWith(chave)).sort((a, b) => (a.data + (a.inicio || '') < b.data + (b.inicio || '') ? -1 : 1));
  for (const p of doMes) {
    const s = servs.get(p.servicoId) || {};
    linha(dataBR(p.data), SEMANA_CURTA[diaSemana(p.data)], s.nome || '', s.sigla || '', nomeTipoPagamento(s.tipoPagamento), (NOME_PERIODO[p.periodo] || p.periodo) + (eh6h(p) ? ' 6h' : ''),
      p.inicio || '', p.fim || '', numero(horasDoPlantao(p), 1), NOME_STATUS[p.status] || p.status, p.trocadoCom || '',
      numero(p.valor), numero(liquido(p.valor, s)), p.dataPagamento ? dataBR(p.dataPagamento) : '', p.observacao || '',
      p.calote ? 'Sim' : '', p.calote ? [p.calote.obs, ((state.calotes || []).find((g) => g.id === p.calote.grupoId) || {}).obs].filter(Boolean).join(' · ') : '');
  }
  if (!doMes.length) linha('Nenhum plantão neste mês.');
  linha('');
  linha('PRODUZIDO POR SERVIÇO (sem cancelados e trocados)');
  linha('Serviço', 'Tipo de pagamento', 'Plantões', 'Horas', 'Bruto', 'Líquido');
  const liqPor = new Map(rL.porServico.map((x) => [x.servicoId, x.valor]));
  for (const x of rB.porServico) {
    const s = servs.get(x.servicoId) || {};
    linha(s.nome || '', nomeTipoPagamento(s.tipoPagamento), x.plantoes, numero(x.horas, 1), numero(x.valor), numero(liqPor.get(x.servicoId)));
  }
  linha('Total', '', rB.plantoes, numero(rB.horas, 1), numero(rB.produzido), numero(rL.produzido));
  linha('');
  linha('PAGAMENTOS PREVISTOS PARA O MÊS');
  linha('Data prevista', 'Serviço', 'Tipo de pagamento', 'Plantões incluídos', 'Bruto previsto', 'Líquido previsto', 'Situação', 'Valor recebido', 'Data recebida', 'Diferença registrada', 'Motivo');
  for (const l of rB.lotes) {
    const s = servs.get(l.servicoId) || {};
    const sit = l.recebido ? 'Recebido' : l.vencido ? 'Vencido' : l.parcial ? 'Parcial' : 'A receber';
    const reg = l.registro;
    linha(dataBR(l.data), s.nome || '', nomeTipoPagamento(s.tipoPagamento), contarPlantoes(l.plantoes), numero(l.previstoBruto), numero(l.previstoLiquido), sit,
      reg ? numero(reg.valorRecebido) : '', reg ? dataBR(reg.dataRecebida) : '',
      reg && Number.isFinite(reg.diferenca) ? numero(reg.diferenca) : '', (reg && reg.motivo) || '');
  }
  if (!rB.lotes.length) linha('Nenhum pagamento previsto neste mês.');
  linha('Total a receber no mês', '', '', '', numero(rB.aReceber.total), numero(rL.aReceber.total));
  linha('Já recebido', '', '', '', numero(rB.aReceber.recebido), numero(rL.aReceber.recebido));
  return '\uFEFF' + L.join('\r\n') + '\r\n';
}
