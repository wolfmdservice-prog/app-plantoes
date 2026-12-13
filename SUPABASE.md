# Sincronização entre aparelhos (Supabase)

O app guarda tudo no próprio aparelho e, se você quiser, sincroniza com um banco de dados seu no
Supabase (plano grátis, sem cartão). Cada pessoa entra com o próprio e-mail e só enxerga a própria
linha da tabela.

## 1. Criar a conta e o projeto

1. Crie uma conta em https://supabase.com (pode entrar com o GitHub).
2. Clique em New project. Escolha um nome (por exemplo `plantoes`), uma senha do banco (guarde,
   mas o app não usa) e a região South America (São Paulo).
3. Espere o projeto ficar pronto (1 a 2 minutos).

## 2. Criar a tabela

No menu da esquerda, abra SQL Editor, clique em New query, cole tudo abaixo e clique em Run:

```sql
create table public.estados (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  dados jsonb not null,
  versao integer not null default 1,
  atualizado_em timestamptz not null default now()
);

alter table public.estados enable row level security;

create policy "dono le" on public.estados
  for select to authenticated using (auth.uid() = user_id);
create policy "dono cria" on public.estados
  for insert to authenticated with check (auth.uid() = user_id);
create policy "dono altera" on public.estados
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.estados to authenticated;
```

Deve aparecer "Success. No rows returned".

## 3. Dizer ao Supabase para onde o link do e-mail volta

O e-mail padrão do Supabase traz um link de entrada. Tocando nele, o app abre já conectado.

1. Abra Authentication > URL Configuration.
2. Em Site URL, coloque `https://wolfmdservice-prog.github.io/app-plantoes/` e salve.
3. Em Redirect URLs, toque em Add URL, coloque o mesmo endereço e salve.

Opcional: com um SMTP próprio (Authentication > Emails > Set up SMTP), dá para editar os modelos
Magic Link e Confirm signup e incluir `{{ .Token }}`; aí o e-mail também traz um código de 6 números,
que se digita em Ajustes > Sincronização. Sem SMTP próprio, o link basta.

O plano grátis manda poucos e-mails por hora. Se o e-mail não chegar, espere alguns minutos e veja o spam.

## 4. Pegar o endereço e a chave pública

Em Project Settings > API (ou no botão Connect, no topo):

- Project URL, algo como `https://abcdefgh.supabase.co`
- a chave publishable (`sb_publishable_...`) ou, nos projetos antigos, a chave anon

As duas são públicas por natureza: ficam no app e a proteção vem das regras da tabela.
Nunca use a chave secret / service_role no app.

Você pode colar as duas em Ajustes > Sincronização em cada aparelho, ou colocar em `js/config.js`
para o app já vir configurado.

## 5. Entrar e fechar a porta

1. No primeiro aparelho: Ajustes > Sincronização > seu e-mail > Receber link no e-mail > toque no link do e-mail
   (se ele abrir no navegador, segure o link, copie sem abrir e cole no campo do app). Já conectado, toque em Criar senha.
2. Depois de entrar no primeiro aparelho, no Supabase abra Authentication > Sign In / Providers
   (em alguns painéis: Authentication > Providers > Email) e desligue "Allow new users to sign up".
   Assim ninguém mais cria conta no seu projeto. Você continua entrando normalmente.
3. Nos outros aparelhos, entre com o mesmo e-mail e a senha. Não precisa de e-mail nem de link.

## Como os dados se juntam

- Cada serviço, plantão, plantão fixo, recebimento e ajuste guarda quando foi alterado.
- Ao sincronizar, vale a alteração mais recente de cada item. Apagar num aparelho apaga nos outros.
- O app sincroniza ao abrir, ao voltar para ele, ao voltar a internet, a cada 2 minutos e
  logo depois de cada alteração. Sem internet, tudo continua funcionando e sobe depois.
- Na primeira vez em que um aparelho que já tem dados entra numa conta que também tem, o app
  pergunta: juntar os dois, ficar só com os da conta ou só com os do aparelho.
- O backup em .txt continua valendo como cópia de segurança.
