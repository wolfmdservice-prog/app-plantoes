import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoVazio, salvarServico, salvarPlantao, marcarRecebido } from '../js/store.js';
import { lotes, resumoMes, totalAno, plantoesEquivalentes, contarPlantoes } from '../js/calculos.js';
import { relatorioMesCSV } from '../js/exportar.js';

function base() {
  const st = estadoVazio(); st.iniciado = true;
  const s = salvarServico(st, { nome: 'Hospital Teste', sigla: 'HTS', valores: { dia: 1000, noite: 1200, h24: 2200, hora: 100, adicional: 0 }, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  return { st, s };
}

test('plantões em números inteiros: 12 h = 1, 24 h = 2', () => {
  assert.equal(plantoesEquivalentes({ periodo: 'dia', inicio: '07:00', fim: '19:00' }), 1);
  assert.equal(plantoesEquivalentes({ periodo: 'noite', inicio: '19:00', fim: '07:00' }), 1);
  assert.equal(plantoesEquivalentes({ periodo: '24h' }), 2);
  assert.equal(plantoesEquivalentes({ periodo: 'pers', inicio: '07:00', fim: '13:00' }), 1); // 6 h conta 1
  assert.equal(plantoesEquivalentes({ periodo: 'pers', inicio: '07:00', fim: '01:00' }), 2); // 18 h conta 2
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-08', periodo: '24h' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-09', periodo: 'noite', status: 'cancelado' });
  const r = resumoMes(st, '2027-01', '2027-01-01');
  assert.equal(r.plantoes, 3);
  assert.equal(r.porServico[0].plantoes, 3);
  assert.equal(totalAno(st, 2027, '2027-01-01').total.plantoes, 3);
  assert.equal(contarPlantoes(lotes(st, '2027-01-01')[0].plantoes), 3);
});

test('recebimento: vale o valor que caiu na conta, não o previsto', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-11-05', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-11-06', periodo: 'noite' });
  marcarRecebido(st, `${s.id}|2026-12-10`, 2050, '2026-12-11', { previsto: 2200 });
  const l = lotes(st, '2026-12-20')[0];
  assert.equal(l.bruto, 2050);
  assert.equal(l.previstoBruto, 2200);
  const r = resumoMes(st, '2026-12', '2026-12-20');
  assert.equal(r.aReceber.total, 2050);
  assert.equal(r.aReceber.recebido, 2050);
  assert.equal(r.aReceber.previsto + r.aReceber.vencido, 0);
  assert.equal(totalAno(st, 2026, '2026-12-20').total.recebido, 2050);
  const reg = st.pagamentos[0];
  assert.equal(reg.previsto, 2200);
  assert.equal(reg.diferenca, undefined); // não escolheu registrar
});

test('diferença do previsto só fica registrada quando escolhida', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-11-05', periodo: 'dia' });
  marcarRecebido(st, `${s.id}|2026-12-10`, 900, '2026-12-11', { previsto: 1000, registrarDiferenca: true, motivo: ' glosa ' });
  const reg = st.pagamentos[0];
  assert.equal(reg.diferenca, -100);
  assert.equal(reg.motivo, 'glosa');
  const csv = relatorioMesCSV(st, '2026-12', '2026-12-20');
  assert.ok(csv.includes('Diferença registrada'));
  assert.ok(csv.includes('-100,00;glosa') || csv.includes('-100,00;"glosa"'));
});
