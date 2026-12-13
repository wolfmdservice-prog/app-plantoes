// Endereço e chave pública do projeto no Supabase, usados pela sincronização.
// A chave aqui é a pública (anon / publishable): ela só deixa cada pessoa, depois de entrar
// com o código do e-mail, ler e gravar os próprios dados (regras da tabela em SUPABASE.md).
// Nunca coloque aqui a chave secreta (service_role / secret).
// Vazio: o app pede o endereço e a chave em Ajustes › Sincronização.
export const SUPABASE_URL = '';
export const SUPABASE_CHAVE = '';
