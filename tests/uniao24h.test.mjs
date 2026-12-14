import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoVazio, salvarServico, salvarPlantao, criarRecorrencia, gerarOcorrencias, marcarRecebido,
  unir24h, unirNasDatas, marcarSeparados, alvosDoServico, duplicarPlantao, editarSerie, tirarPeriodo,
} from '../js/store.js';

function base() {
  const st = estadoVazio(); st.iniciado = true;
  const s = salvarServico(st, { nome: 'Hospital Teste', sigla: 'HTS', valores: { dia: 1000, noite: 1200, h24: 2100, hora: 100, adicional: 0 }, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  const o = salvarServico(st, { nome: 'Outro', sigla: 'OUT', valores: { dia: 900, noite: 900, h24: 1800, hora: 80, adicional: 0 }, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  return { st, s, o };
}

const doDia = (st, data) => st.plantoes.filter((p) => p.data === data);

test('dia + noite do mesmo serviço viram um 24h com o valor de 24h do serviço', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia', observacao: 'UTI 1' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'noite', observacao: 'UTI 2' });
  const u = unir24h(st, s.id, '2027-01-05');
  assert.ok(u);
  const lista = doDia(st, '2027-01-05');
  assert.equal(lista.length, 1);
  assert.equal(u.periodo, '24h');
  assert.equal(u.valor, 2100);
  assert.equal(u.valorManual, false);
  assert.equal(u.inicio, '07:00');
  assert.equal(u.fim, '07:00');
  assert.equal(u.observacao, 'UTI 1 · UTI 2');
  assert.equal(u.dataPagamento, '2027-02-10');
});

test('valor digitado em um dos dois: o 24h fica com a soma', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia', valor: 1500, valorManual: true });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'noite' });
  const u = unir24h(st, s.id, '2027-01-05');
  assert.equal(u.valor, 2700);
  assert.equal(u.valorManual, true);
});

test('serviços diferentes, cancelado, trocado e pago não se unem', () => {
  const { st, s, o } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia' });
  salvarPlantao(st, { servicoId: o.id, data: '2027-01-05', periodo: 'noite' });
  assert.equal(unir24h(st, s.id, '2027-01-05'), null);
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-06', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-06', periodo: 'noite', status: 'cancelado' });
  assert.equal(unir24h(st, s.id, '2027-01-06'), null);
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-07', periodo: 'dia', status: 'trocado', trocadoCom: 'Ana' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-07', periodo: 'noite' });
  assert.equal(unir24h(st, s.id, '2027-01-07'), null);
  salvarPlantao(st, { servicoId: s.id, data: '2026-11-02', periodo: 'dia' });
  marcarRecebido(st, `${s.id}|2026-12-10`, 1000, '2026-12-10');
  salvarPlantao(st, { servicoId: s.id, data: '2026-11-02', periodo: 'noite' });
  assert.equal(unir24h(st, s.id, '2026-11-02'), null);
  assert.equal(st.plantoes.length, 8);
});

test('status: realizado só se os dois eram realizados', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-01', periodo: 'dia', status: 'realizado' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-01', periodo: 'noite', status: 'realizado' });
  assert.equal(unir24h(st, s.id, '2026-12-01').status, 'realizado');
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'dia', status: 'realizado' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-02', periodo: 'noite' });
  assert.equal(unir24h(st, s.id, '2026-12-02').status, 'agendado');
});

test('plantão fixo + avulso: une e a data vira exceção da série', () => {
  const { st, s } = base();
  const rec = criarRecorrencia(st, { servicoId: s.id, periodo: 'noite', padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: '2026-12-15' }, '2026-12-12');
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-22', periodo: 'dia' });
  const u = unir24h(st, s.id, '2026-12-22');
  assert.equal(u.periodo, '24h');
  assert.equal(u.recorrenciaId, null);
  assert.ok(rec.excecoes.includes('2026-12-22'));
  gerarOcorrencias(st, '2026-12-13');
  assert.equal(doDia(st, '2026-12-22').length, 1);
  assert.equal(doDia(st, '2026-12-29').length, 1); // a série continua
  assert.equal(doDia(st, '2026-12-29')[0].periodo, 'noite');
});

test('ocorrência movida usa a data original como exceção', () => {
  const { st, s } = base();
  const rec = criarRecorrencia(st, { servicoId: s.id, periodo: 'noite', padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: '2026-12-15' }, '2026-12-12');
  const p = st.plantoes.find((x) => x.data === '2026-12-22');
  editarSerie(st, p.id, { servicoId: s.id, data: '2026-12-23', periodo: 'noite', status: 'agendado', valorManual: false }, null, 'este', '2026-12-12');
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-23', periodo: 'dia' });
  assert.ok(unir24h(st, s.id, '2026-12-23'));
  assert.ok(rec.excecoes.includes('2026-12-22'));
  gerarOcorrencias(st, '2026-12-13');
  assert.equal(doDia(st, '2026-12-22').length, 0);
  assert.equal(doDia(st, '2026-12-23').length, 1);
});

test('duas séries fixas no mesmo dia não se unem', () => {
  const { st, s } = base();
  criarRecorrencia(st, { servicoId: s.id, periodo: 'dia', padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: '2026-12-15' }, '2026-12-12');
  criarRecorrencia(st, { servicoId: s.id, periodo: 'noite', padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: '2026-12-15' }, '2026-12-12');
  const unidos = unirNasDatas(st, alvosDoServico(st, s.id));
  assert.equal(unidos.length, 0);
  assert.equal(doDia(st, '2026-12-22').length, 2);
});

test('série nova encontra avulsos do outro período e une só esses', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2026-12-22', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia' });
  criarRecorrencia(st, { servicoId: s.id, periodo: 'noite', padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: '2026-12-15' }, '2026-12-12');
  const unidos = unirNasDatas(st, alvosDoServico(st, s.id));
  assert.deepEqual(unidos.map((u) => u.p.data).sort(), ['2026-12-22', '2027-01-05']);
  assert.equal(unidos[0].ids.length, 2);
});

test('SEPARAR: plantões marcados não se unem de novo; duplicar tira a marca', () => {
  const { st, s } = base();
  const d = salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia' });
  const n = salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'noite' });
  marcarSeparados(st, [d.id, n.id]);
  assert.equal(unir24h(st, s.id, '2027-01-05'), null);
  const copia = duplicarPlantao(st, d.id, '2027-01-12');
  assert.ok(!copia.naoUnir);
});

test('desligado nos ajustes: nada se une', () => {
  const { st, s } = base();
  st.ajustes.unir24h = false;
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'noite' });
  assert.equal(unir24h(st, s.id, '2027-01-05'), null);
  assert.equal(unirNasDatas(st, [{ servicoId: s.id, data: '2027-01-05' }]).length, 0);
});

test('personalizado não entra na união', () => {
  const { st, s } = base();
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'dia' });
  salvarPlantao(st, { servicoId: s.id, data: '2027-01-05', periodo: 'pers', inicio: '19:00', fim: '01:00' });
  assert.equal(unir24h(st, s.id, '2027-01-05'), null);
});

test('exclusão rápida tira só o período tocado de um 24h', () => {
  const { st, s } = base();
  const p = salvarPlantao(st, { servicoId: s.id, data: '2027-02-03', periodo: '24h' });
  const r = tirarPeriodo(st, p.id, 'dia');
  assert.equal(r.periodo, 'noite');
  assert.equal(r.valor, 1200);
  assert.equal(r.inicio, '19:00');
  assert.equal(doDia(st, '2027-02-03').length, 1);
  assert.equal(tirarPeriodo(st, p.id, 'noite'), null);
  assert.equal(doDia(st, '2027-02-03').length, 0);
  const m = salvarPlantao(st, { servicoId: s.id, data: '2027-02-04', periodo: '24h', valor: 3000, valorManual: true });
  const r2 = tirarPeriodo(st, m.id, 'noite');
  assert.equal(r2.periodo, 'dia');
  assert.equal(r2.valor, 1500);
  assert.equal(r2.valorManual, true);
});

test('exclusão rápida num 24h de plantão fixo não deixa a série recriar o 24h', () => {
  const { st, s } = base();
  const rec = criarRecorrencia(st, { servicoId: s.id, periodo: '24h', tipo: 'semanal', dias: [3], intervalo: 1, dataInicio: '2027-03-01', valor: null }, '2027-03-01');
  const p = st.plantoes.find((x) => x.recorrenciaId === rec.id);
  assert.ok(p);
  tirarPeriodo(st, p.id, 'noite');
  gerarOcorrencias(st);
  const doDiaP = doDia(st, p.data);
  assert.equal(doDiaP.length, 1);
  assert.equal(doDiaP[0].periodo, 'dia');
});
