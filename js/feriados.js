// Feriados nacionais do Brasil, calculados para qualquer ano.
// Carnaval (segunda e terça) e Corpus Christi são pontos facultativos,
// mas os bancos não abrem; por isso contam para o ajuste de dia útil.

import { ymd, somaDias, diaSemana } from './util.js';

function pascoa(ano) {
  // Algoritmo de Meeus/Jones/Butcher
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(ano, mes, dia);
}

const cache = new Map();

export function feriadosNacionais(ano) {
  if (cache.has(ano)) return cache.get(ano);
  const p = pascoa(ano);
  const lista = [
    [ymd(ano, 1, 1), 'Confraternização Universal'],
    [somaDias(p, -48), 'Carnaval'],
    [somaDias(p, -47), 'Carnaval'],
    [somaDias(p, -2), 'Sexta-feira Santa'],
    [ymd(ano, 4, 21), 'Tiradentes'],
    [ymd(ano, 5, 1), 'Dia do Trabalho'],
    [somaDias(p, 60), 'Corpus Christi'],
    [ymd(ano, 9, 7), 'Independência'],
    [ymd(ano, 10, 12), 'Nossa Senhora Aparecida'],
    [ymd(ano, 11, 2), 'Finados'],
    [ymd(ano, 11, 15), 'Proclamação da República'],
    [ymd(ano, 11, 20), 'Dia da Consciência Negra'],
    [ymd(ano, 12, 25), 'Natal'],
  ];
  const mapa = new Map(lista);
  cache.set(ano, mapa);
  return mapa;
}

// extras: lista de { data, nome } cadastrados pelo usuário (feriados municipais)
export function nomeFeriado(data, extras = []) {
  const ano = Number(data.slice(0, 4));
  const n = feriadosNacionais(ano).get(data);
  if (n) return n;
  const x = extras.find((f) => f.data === data);
  return x ? x.nome || 'Feriado' : null;
}

export function ehFeriado(data, extras = []) {
  return nomeFeriado(data, extras) !== null;
}

export function ehDiaUtil(data, extras = []) {
  const dw = diaSemana(data);
  return dw !== 0 && dw !== 6 && !ehFeriado(data, extras);
}

export function ehFimDeSemanaOuFeriado(data, extras = []) {
  const dw = diaSemana(data);
  return dw === 0 || dw === 6 || ehFeriado(data, extras);
}
