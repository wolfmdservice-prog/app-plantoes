import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoVazio, salvarServico, salvarPlantao, unirNasDatas, criarRecorrencia, editarSerie, migrar, converter6h, validarBackup, exportar,
} from '../js/store.js';
import { resumoMes, horasDoPlantao, eh6h, conflitos, valorSugerido, nomePeriodo } from '../js/calculos.js';
import { relatorioMesCSV } from '../js/exportar.js';

const HOJE = '2026-12-26';

function base() {
  const st = estadoVazio(); st.iniciado = true;
  const s = salvarServico(st, { nome: 'Hospital Teste', sigla: 'HTS', cidade: '', valores: { dia: 1000, noite: 1200, h24: 2200, hora: 100, adicional: 200 }, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  return { st, s };
}

test('6 horas: metade do valor de 12 h, horário e horas', () => {
  const { st, s } = base();
  const d = salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'dia', duracao: 6 }); // quarta
  const n = salvarPlantao(st, { servicoId: s.id, data: '2026-12-03', periodo: 'noite', duracao: 6 });
  assert.equal(eh6h(d), true);
  assert.equal(d.valor, 500);
  assert.equal(n.valor, 600);
  assert.equal(d.inicio, '07:00'); assert.equal(d.fim, '13:00');
  assert.equal(n.inicio, '19:00'); assert.equal(n.fim, '01:00');
  assert.equal(horasDoPlantao(d), 6);
  assert.equal(nomePeriodo(n), 'noite 6h');
  // fim de semana: o adicional também vai pela metade
  const sab = salvarPlantao(st, { servicoId: s.id, data: '2026-12-05', periodo: 'dia', duracao: 6 });
  assert.equal(sab.valor, 600);
  assert.equal(valorSugerido(s, 'dia', '2026-12-02', '07:00', '19:00', [], null), 1000);
  // 12 h não leva o campo
  const doze = salvarPlantao(st, { servicoId: s.id, data: '2026-12-04', periodo: 'dia', duracao: 12 });
  assert.equal('duracao' in doze, false);
  assert.equal(doze.valor, 1000);
});

test('6 horas com início escolhido: fim 6 h depois e período pelo início', () => {
  const { st, s } = base();
  const t = salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'dia', duracao: 6, inicio: '13:00' });
  assert.equal(t.fim, '19:00'); assert.equal(t.periodo, 'dia'); assert.equal(t.valor, 500);
  const m = salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'dia', duracao: 6, inicio: '07:00' });
  // manhã e tarde não conflitam; um 12 h de dia conflita com os dois
  assert.equal(conflitos(st, m, st.ajustes).length, 0);
  assert.equal(conflitos(st, { id: 'x', data: '2026-12-02', periodo: 'dia', inicio: '07:00', fim: '19:00' }, st.ajustes).length, 2);
  // virar 12 h de novo tira o campo e volta o horário padrão
  const v = salvarPlantao(st, { id: t.id, duracao: 12, valor: undefined });
  assert.equal('duracao' in v, false); assert.equal(v.inicio, '07:00'); assert.equal(v.fim, '19:00'); assert.equal(v.valor, 1000);
});

test('6 horas de dia e de noite no mesmo dia não viram 24h', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-10', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-10', periodo: 'noite', duracao: 6 });
  const r = unirNasDatas(st, [{ servicoId: s.id, data: '2026-12-10' }]);
  assert.equal(r.length, 0);
  assert.equal(st.plantoes.length, 2);
  // 6 h de dia com 12 h de noite também não
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-11', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-11', periodo: 'noite' });
  assert.equal(unirNasDatas(st, [{ servicoId: s.id, data: '2026-12-11' }]).length, 0);
  // 12 h + 12 h continuam virando 24h
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-12', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-12', periodo: 'noite' });
  assert.equal(unirNasDatas(st, [{ servicoId: s.id, data: '2026-12-12' }]).length, 1);
});

test('resumo: 6 h soma 6 horas e conta como plantão inteiro', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-03', periodo: 'dia' });
  const r = resumoMes(st, '2026-12', HOJE);
  assert.equal(r.horas, 18);
  assert.equal(r.produzido, 1500);
  assert.equal(r.plantoes, 2);
});

test('plantão fixo de 6 horas gera 6 h e pode virar 12 h', () => {
  const { st, s } = base();
  const rec = criarRecorrencia(st, { servicoId: s.id, periodo: 'noite', duracao: 6, padrao: 'semanal', intervalo: 1, diasSemana: [3], dataInicio: '2026-12-02' }, HOJE);
  assert.equal(rec.duracao, 6); assert.equal(rec.fim, '01:00');
  const prox = st.plantoes.filter((p) => p.recorrenciaId === rec.id && p.data >= HOJE);
  assert.ok(prox.length > 10);
  assert.ok(prox.every((p) => eh6h(p) && [600, 700].includes(p.valor) && p.fim === '01:00'));
  editarSerie(st, prox[0].id, { servicoId: s.id, data: prox[0].data, periodo: 'noite', duracao: 12, observacao: '', status: 'agendado', valorManual: false }, null, 'todos', HOJE);
  const depois = st.plantoes.filter((p) => p.recorrenciaId === rec.id && p.data >= HOJE);
  assert.ok(depois.length > 10);
  assert.ok(depois.every((p) => !eh6h(p) && [1200, 1400].includes(p.valor) && p.fim === '07:00'));
});

test('conversão: personalizado de 6 h vira 6 horas; pago e valor digitado ficam', () => {
  const { st, s } = base();
  const a = salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'pers', inicio: '13:00', fim: '19:00' });
  const b = salvarPlantao(st, { servicoId: s.id, data: '2026-12-03', periodo: 'pers', inicio: '19:00', fim: '01:00', status: 'pago' });
  const c = salvarPlantao(st, { servicoId: s.id, data: '2026-12-04', periodo: 'pers', inicio: '07:00', fim: '13:00', valor: 777, valorManual: true });
  const d = salvarPlantao(st, { servicoId: s.id, data: '2026-12-01', periodo: 'pers', inicio: '07:00', fim: '15:00' });
  assert.equal(a.valor, 600); // 6 h × R$ 100 antes
  st.versao = 1;
  migrar(st);
  assert.equal(st.versao, 2);
  assert.equal(a.periodo, 'dia'); assert.equal(a.duracao, 6); assert.equal(a.inicio, '13:00'); assert.equal(a.valor, 500);
  assert.equal(b.periodo, 'noite'); assert.equal(b.duracao, 6); assert.equal(b.valor, 600); // pago: valor fica
  assert.equal(c.valor, 777);
  assert.equal(d.periodo, 'pers'); assert.equal('duracao' in d, false);
  // já na versão 2, personalizado de 6 h novo não é convertido
  const e = salvarPlantao(st, { servicoId: s.id, data: '2026-12-08', periodo: 'pers', inicio: '07:00', fim: '13:00' });
  migrar(st);
  assert.equal(e.periodo, 'pers');
  assert.equal(converter6h(st), 1);
});

test('backup antigo é convertido; CSV mostra 6h', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'pers', inicio: '13:00', fim: '19:00' });
  const txt = exportar(st).replace(/"versao": *2/, '"versao": 1');
  const novo = validarBackup(txt);
  const p = novo.plantoes[0];
  assert.equal(p.duracao, 6); assert.equal(p.valor, 500);
  const csv = relatorioMesCSV(novo, '2026-12', HOJE);
  assert.ok(csv.includes('Dia 6h'));
});

test('dois de 6 h no mesmo período viram 12 h; com o outro período completo, 24h', async () => {
  const { unirNasDatas: unir, textoUniao } = await import('../js/store.js');
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-09', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-09', periodo: 'dia', duracao: 6, inicio: '13:00' });
  let r = unir(st, [{ servicoId: s.id, data: '2026-12-09' }]);
  assert.equal(r.length, 1); assert.equal(r[0].tipo, '12h');
  const doze = st.plantoes.filter((p) => p.data === '2026-12-09');
  assert.equal(doze.length, 1);
  assert.equal(eh6h(doze[0]), false); assert.equal(doze[0].valor, 1000); assert.equal(doze[0].inicio, '07:00'); assert.equal(doze[0].fim, '19:00');
  assert.ok(textoUniao(r).includes('12 h de dia'));
  // noite: dois 6 h + o 12 h de dia já existente → 24h
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-09', periodo: 'noite', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-09', periodo: 'noite', duracao: 6 });
  r = unir(st, [{ servicoId: s.id, data: '2026-12-09' }]);
  assert.equal(r.length, 1); assert.equal(r[0].tipo, '24h'); assert.equal(r[0].ids.length, 3);
  const fim = st.plantoes.filter((p) => p.data === '2026-12-09');
  assert.equal(fim.length, 1); assert.equal(fim[0].periodo, '24h'); assert.equal(fim[0].valor, 2200);
  // serviços diferentes não se juntam; pago e calote também não
  const s2 = salvarServico(st, { nome: 'Outro', sigla: 'OUT', valores: { dia: 800, noite: 900 }, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-16', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s2.id, data: '2026-12-16', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-17', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-17', periodo: 'dia', duracao: 6, status: 'pago' });
  assert.equal(unir(st, [{ servicoId: s.id, data: '2026-12-16' }, { servicoId: s2.id, data: '2026-12-16' }, { servicoId: s.id, data: '2026-12-17' }]).length, 0);
  // com a união desligada, nada se junta
  st.ajustes.unir24h = false;
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-18', periodo: 'dia', duracao: 6 });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-18', periodo: 'dia', duracao: 6 });
  assert.equal(unir(st, [{ servicoId: s.id, data: '2026-12-18' }]).length, 0);
});

test('noite de 6 h depois da meia-noite: conflito com o 12 h e agenda no dia seguinte', async () => {
  const { gerarICS } = await import('../js/exportar.js');
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-09', periodo: 'noite' });
  const m = salvarPlantao(st, { servicoId: s.id, data: '2026-12-10', periodo: 'noite', duracao: 6, inicio: '01:00' });
  assert.equal(m.periodo, 'noite'); assert.equal(m.fim, '07:00');
  assert.equal(conflitos(st, { id: 'x', data: '2026-12-09', periodo: 'noite', duracao: 6, inicio: '01:00', fim: '07:00' }, st.ajustes).length, 1);
  const ics = gerarICS(st).texto;
  assert.ok(ics.includes('DTSTART:20261211T010000'), ics);
  assert.ok(ics.includes('DTEND:20261211T070000'));
});
