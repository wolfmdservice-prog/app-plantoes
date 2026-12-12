import test from 'node:test';
import assert from 'node:assert/strict';
import { dataPelaRegra, ajustarDiaUtil, dataPagamento } from '../js/regras.js';
import { feriadosNacionais, ehDiaUtil } from '../js/feriados.js';

// Tabela da lista de funções (seção 4), plantões de 05/11/2026 e 28/11/2026
const casos = [
  [{ tipo: 'diaFixo', dia: 10 }, '2026-12-10', '2026-12-10'],
  [{ tipo: 'nMeses', dia: 20, meses: 2 }, '2027-01-20', '2027-01-20'],
  [{ tipo: 'fechamento', fecha: 25, dia: 15 }, '2026-12-15', '2027-01-15'],
  [{ tipo: 'nDias', dias: 30 }, '2026-12-05', '2026-12-28'],
  [{ tipo: 'semanal', diaSemana: 5 }, '2026-11-13', '2026-12-04'],
];

for (const [regra, e05, e28] of casos) {
  test(`regra ${regra.tipo}`, () => {
    assert.equal(dataPelaRegra('2026-11-05', regra), e05);
    assert.equal(dataPelaRegra('2026-11-28', regra), e28);
  });
}

test('adiar 05/12/2026 (sábado) vai para 07/12', () => {
  assert.equal(ajustarDiaUtil('2026-12-05', 'adiar'), '2026-12-07');
  assert.equal(ajustarDiaUtil('2026-12-05', 'antecipar'), '2026-12-04');
  assert.equal(ajustarDiaUtil('2026-12-05', 'manter'), '2026-12-05');
});

test('15/11/2026 é domingo e feriado: adiado para 16/11', () => {
  assert.equal(ajustarDiaUtil('2026-11-15', 'adiar'), '2026-11-16');
});

test('dia fixo em mês curto usa o último dia', () => {
  assert.equal(dataPelaRegra('2027-01-15', { tipo: 'diaFixo', dia: 31 }), '2027-02-28');
});

test('virada de ano', () => {
  assert.equal(dataPelaRegra('2026-12-20', { tipo: 'diaFixo', dia: 10 }), '2027-01-10');
  assert.equal(dataPelaRegra('2026-12-28', { tipo: 'fechamento', fecha: 25, dia: 15 }), '2027-02-15');
});

test('feriados nacionais de 2026', () => {
  const f = feriadosNacionais(2026);
  for (const d of ['2026-01-01', '2026-02-16', '2026-02-17', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20', '2026-12-25']) {
    assert.ok(f.has(d), d);
  }
  assert.equal(ehDiaUtil('2026-11-20'), false);
  assert.equal(ehDiaUtil('2026-11-19'), true);
});

test('feriado municipal cadastrado conta para o ajuste', () => {
  const extras = [{ data: '2026-12-10', nome: 'Aniversário da cidade' }];
  const s = { regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'adiar' };
  assert.equal(dataPagamento('2026-11-03', s, extras), '2026-12-11');
});
