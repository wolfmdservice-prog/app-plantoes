// Utilitários de data, dinheiro e texto. Sem dependências do navegador:
// usado também pelos testes no Node.

// ---------- Datas ----------
// Todas as datas do app são texto 'AAAA-MM-DD', sempre no fuso local.

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function ymd(y, m, d) {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function parseData(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

export function paraDate(s) {
  const { y, m, d } = parseData(s);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function deDate(dt) {
  return ymd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function hoje() {
  return deDate(new Date());
}

export function diasNoMes(y, m) {
  return new Date(y, m, 0).getDate();
}

export function somaDias(s, n) {
  const dt = paraDate(s);
  dt.setDate(dt.getDate() + n);
  return deDate(dt);
}

// Mesmo dia N meses depois; se o mês for mais curto, último dia do mês.
export function somaMeses(s, n) {
  const { y, m, d } = parseData(s);
  return dataNoMes(y, m + n, d);
}

// Dia d do mês (y, m), aceitando m fora de 1..12 e ajustando d ao tamanho do mês.
export function dataNoMes(y, m, d) {
  const total = (y * 12 + (m - 1));
  const yy = Math.floor(total / 12);
  const mm = (total % 12 + 12) % 12 + 1;
  return ymd(yy, mm, Math.min(d, diasNoMes(yy, mm)));
}

export function diaSemana(s) {
  return paraDate(s).getDay(); // 0 = domingo
}

export function difDias(a, b) {
  // b - a em dias
  return Math.round((paraDate(b) - paraDate(a)) / 86400000);
}

export function inicioSemana(s, primeiro = 0) {
  const dw = diaSemana(s);
  return somaDias(s, -((dw - primeiro + 7) % 7));
}

export function chaveMes(s) {
  return s.slice(0, 7); // 'AAAA-MM'
}

export function somaMesChave(chave, n) {
  const [y, m] = chave.split('-').map(Number);
  return dataNoMes(y, m + n, 1).slice(0, 7);
}

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
export const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const SEMANA_CURTA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
export const SEMANA_LETRA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function nomeMes(chave) {
  const [, m] = chave.split('-').map(Number);
  return MESES[m - 1];
}

export function dataBR(s) {
  const { y, m, d } = parseData(s);
  return `${pad2(d)}/${pad2(m)}/${y}`;
}

export function dataCurta(s) {
  const { m, d } = parseData(s);
  return `${pad2(d)}/${pad2(m)}`;
}

// ---------- Horas ----------

export function minutos(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}

// Duração em horas de um turno; se o fim é antes do início, passa da meia-noite.
export function duracaoHoras(inicio, fim) {
  let dif = minutos(fim) - minutos(inicio);
  if (dif <= 0) dif += 24 * 60;
  return dif / 60;
}

// Soma horas a um horário, dando a volta na meia-noite: somaHoras('19:00', 6) → '01:00'.
export function somaHoras(hhmm, h) {
  const t = (((minutos(hhmm) + Math.round(h * 60)) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
}

// ---------- Dinheiro ----------

export function reais(v, casas = 2) {
  const n = Number(v) || 0;
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function reaisCurto(v) {
  const n = Number(v) || 0;
  return Number.isInteger(n) ? reais(n, 0) : reais(n, 2);
}

// Lê '1.400,50', '1400.5' ou '1400' como número.
export function lerValor(txt) {
  if (typeof txt === 'number') return txt;
  let s = String(txt || '').trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function valorEditavel(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function arred(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// ---------- Texto ----------

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
