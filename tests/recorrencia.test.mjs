import test from 'node:test';
import assert from 'node:assert/strict';
import { datasDaRecorrencia, descreverRecorrencia } from '../js/recorrencia.js';

test('toda terça', () => {
  const r = { padrao: 'semanal', intervalo: 1, diasSemana: [2], dataInicio: '2026-11-01' };
  assert.deepEqual(datasDaRecorrencia(r, '2026-11-30'), ['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24']);
  assert.equal(descreverRecorrencia(r), 'Toda terça');
});

test('sábado sim, sábado não', () => {
  const r = { padrao: 'semanal', intervalo: 2, diasSemana: [6], dataInicio: '2026-11-07' };
  assert.deepEqual(datasDaRecorrencia(r, '2026-12-31'), ['2026-11-07', '2026-11-21', '2026-12-05', '2026-12-19']);
});

test('12x36 a cada 2 dias', () => {
  const r = { padrao: 'ciclo', cicloDias: 2, dataInicio: '2026-11-28' };
  assert.deepEqual(datasDaRecorrencia(r, '2026-12-04'), ['2026-11-28', '2026-11-30', '2026-12-02', '2026-12-04']);
  assert.match(descreverRecorrencia(r), /12x36/);
});

test('todo dia 31 usa o último dia do mês', () => {
  const r = { padrao: 'mensal', mensalModo: 'dia', diaMes: 31, dataInicio: '2027-01-01' };
  assert.deepEqual(datasDaRecorrencia(r, '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('2º sábado do mês e último domingo', () => {
  const r = { padrao: 'mensal', mensalModo: 'posicao', ordem: 2, diaSemanaMes: 6, dataInicio: '2026-11-01' };
  assert.deepEqual(datasDaRecorrencia(r, '2027-01-31'), ['2026-11-14', '2026-12-12', '2027-01-09']);
  const u = { padrao: 'mensal', mensalModo: 'posicao', ordem: 5, diaSemanaMes: 0, dataInicio: '2026-11-01' };
  assert.deepEqual(datasDaRecorrencia(u, '2026-12-31'), ['2026-11-29', '2026-12-27']);
});

test('término por data e por número de ocorrências', () => {
  const base = { padrao: 'semanal', intervalo: 1, diasSemana: [1, 4], dataInicio: '2026-11-02' };
  assert.deepEqual(datasDaRecorrencia({ ...base, terminoTipo: 'ocorrencias', ocorrencias: 3 }, '2027-12-31'), ['2026-11-02', '2026-11-05', '2026-11-09']);
  assert.deepEqual(datasDaRecorrencia({ ...base, terminoTipo: 'data', dataFim: '2026-11-08' }, '2027-12-31'), ['2026-11-02', '2026-11-05']);
});
