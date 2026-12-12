import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoVazio, salvarServico, salvarPlantao, criarRecorrencia, editarSerie, gerarOcorrencias, marcarRecebido, dadosExemplo } from '../js/store.js';
import { totalAno } from '../js/calculos.js';
import { gerarICS, relatorioMesCSV } from '../js/exportar.js';

function base() {
  const st = estadoVazio(); st.iniciado = true;
  const s = salvarServico(st, { nome: 'Hospital Teste', sigla: 'HTS', cidade: 'Cidade', valores: { dia: 1000, noite: 1200, h24: 2200, hora: 100, adicional: 0 }, descontoPct: 10, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  return { st, s };
}

test('mover só uma ocorrência de plantão fixo', () => {
  const { st, s } = base();
  criarRecorrencia(st, { servicoId: s.id, periodo: 'noite', padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: '2026-12-15' }, '2026-12-12');
  const p = st.plantoes.find((x) => x.data === '2026-12-22');
  editarSerie(st, p.id, { servicoId: s.id, data: '2026-12-23', periodo: 'noite', observacao: '', status: 'agendado', trocadoCom: '', valorManual: false }, null, 'este', '2026-12-12');
  gerarOcorrencias(st, '2026-12-13');
  const dez = st.plantoes.filter((x) => x.data.startsWith('2026-12')).map((x) => x.data).sort();
  assert.deepEqual(dez, ['2026-12-15', '2026-12-23', '2026-12-29']);
  const movido = st.plantoes.find((x) => x.data === '2026-12-23');
  assert.equal(movido.dataOrigem, '2026-12-22');
  assert.ok(movido.recorrenciaId);
});

test('total do ano por serviço', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-11-05', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-05', periodo: 'noite' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-20', periodo: 'dia', status: 'cancelado' });
  marcarRecebido(st, `${s.id}|2026-12-10`, 900, '2026-12-10');
  const t = totalAno(st, 2026, '2026-12-12');
  assert.equal(t.linhas.length, 1);
  assert.equal(t.total.plantoes, 2);
  assert.equal(t.total.produzido, 2200);
  assert.equal(t.total.recebido, 900);
  assert.equal(t.total.aReceber, 0); // o de dezembro é pago em janeiro de 2027
  const t27 = totalAno(st, 2027, '2026-12-12');
  assert.equal(t27.total.aReceber, 1200);
  const liq = totalAno(st, 2026, '2026-12-12', 'liquido');
  assert.equal(liq.total.produzido, 1980);
});

test('exportar agenda .ics', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-15', periodo: 'noite' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-16', periodo: '24h' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-01', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-17', periodo: 'dia', status: 'cancelado' });
  const { texto, quantidade } = gerarICS(st, { desde: '2026-12-12' });
  assert.equal(quantidade, 2);
  assert.match(texto, /DTSTART:20261215T190000\r\nDTEND:20261216T070000/);
  assert.match(texto, /DTSTART:20261216T070000\r\nDTEND:20261217T070000/);
  assert.match(texto, /SUMMARY:Plantão HTS · Noite/);
  assert.match(texto, /LOCATION:Hospital Teste\\, Cidade/);
  assert.ok(texto.startsWith('BEGIN:VCALENDAR\r\n') && texto.endsWith('END:VCALENDAR\r\n'));
  assert.ok(texto.split('\r\n').every((l) => l.length <= 75));
  assert.equal(gerarICS(st).quantidade, 3);
});

test('relatório do mês em planilha (.csv)', () => {
  const st = dadosExemplo('2026-12-12');
  const csv = relatorioMesCSV(st, '2026-12', '2026-12-12');
  assert.ok(csv.startsWith('﻿'));
  assert.match(csv, /Relatório de plantões · dezembro de 2026/);
  assert.match(csv, /PLANTÕES DO MÊS/);
  assert.match(csv, /PAGAMENTOS PREVISTOS PARA O MÊS/);
  assert.ok(!/undefined|NaN/.test(csv));
  const linhas = csv.split('\r\n').filter((l) => /^\d{2}\/12\/2026;/.test(l));
  assert.ok(linhas.length > 3);
});

test('tipo de pagamento Dividendos (Sociedade Médica)', async () => {
  const { TIPOS_PAGAMENTO, nomeTipoPagamento } = await import('../js/store.js');
  assert.ok(TIPOS_PAGAMENTO.includes('Dividendos'));
  assert.equal(nomeTipoPagamento('Dividendos'), 'Dividendos (Sociedade Médica)');
  const { st, s } = base();
  const soc = salvarServico(st, { nome: 'Sociedade X', sigla: 'SOC', tipoPagamento: 'Dividendos', valores: { dia: 2000, noite: 2000, h24: 4000, hora: 0, adicional: 0 }, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-11-05', periodo: 'dia' });
  salvarPlantao(st, { servicoId: soc.id, data: '2026-11-06', periodo: 'dia' });
  const t = totalAno(st, 2026, '2026-12-12');
  const div = t.porTipo.find((x) => x.tipo === 'Dividendos');
  assert.equal(div.produzido, 2000);
  assert.equal(t.porTipo.find((x) => x.tipo === 'PJ').produzido, 1000);
  const csv = relatorioMesCSV(st, '2026-11', '2026-12-12');
  assert.match(csv, /Sociedade X;SOC;Dividendos \(Sociedade Médica\);/);
});
