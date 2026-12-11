-- =====================================================================
-- Balcão · banco de dados na nuvem (Supabase)
--
-- Como usar (uma vez só):
-- 1. Crie uma conta grátis em supabase.com e um projeto novo
--    (escolha a região São Paulo).
-- 2. No projeto, abra "SQL Editor", cole este arquivo inteiro e clique em "Run".
--    Pode rodar de novo quantas vezes precisar: não apaga nenhum dado.
-- 3. Em "Authentication" › "URL Configuration", coloque em "Site URL" o
--    endereço onde o Balcão vai ficar no ar (ex.: https://seu-balcao.pages.dev).
-- 4. Clique em "Connect" no topo do projeto e copie o "Project URL" e a
--    "Publishable key" (começa com sb_publishable_). Essas duas vão no
--    Balcao.html, nesta linha:
--        const NUVEM = {url:"", chave:""};
--    A publishable key é pública por natureza: quem protege os dados são as
--    regras abaixo, que deixam cada pessoa ver só a própria loja.
--    NUNCA use a "Secret key" (sb_secret_...) nem a antiga "service_role":
--    elas passam por cima dessas regras.
-- 5. Opcional: nas configurações de e-mail do "Authentication", dá para
--    desligar a confirmação por e-mail ("Confirm email") se não quiser
--    que a pessoa confirme o e-mail antes de entrar.
-- =====================================================================

create table if not exists public.lojas (
  id            uuid primary key references auth.users(id) on delete cascade,
  dados         jsonb,
  versao        bigint not null default 1,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.lojas enable row level security;

-- Cada pessoa só enxerga e altera a própria loja.
drop policy if exists "ver a propria loja" on public.lojas;
drop policy if exists "criar a propria loja" on public.lojas;
drop policy if exists "alterar a propria loja" on public.lojas;
drop policy if exists "apagar a propria loja" on public.lojas;

create policy "ver a propria loja"     on public.lojas for select to authenticated using (auth.uid() = id);
create policy "criar a propria loja"   on public.lojas for insert to authenticated with check (auth.uid() = id);
create policy "alterar a propria loja" on public.lojas for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "apagar a propria loja"  on public.lojas for delete to authenticated using (auth.uid() = id);

-- Libera a tabela para o Balcão (contas logadas). Projetos novos do Supabase
-- não liberam tabelas sozinhos; sem esta linha o Balcão não consegue ler
-- nem salvar. Quem não está logado continua sem acesso nenhum.
grant select, insert, update, delete on table public.lojas to authenticated;

-- ---------------------------------------------------------------------
-- Rede de segurança: histórico de cada loja.
-- Antes de cada salvamento, guarda uma cópia da versão anterior: no máximo
-- uma cópia por hora por loja, e só as últimas 48. Cada pessoa só enxerga o
-- histórico da própria loja. Como voltar para uma cópia: veja o README.
-- ---------------------------------------------------------------------
create table if not exists public.lojas_historico (
  id bigserial primary key,
  loja_id uuid not null references public.lojas(id) on delete cascade,
  versao bigint not null,
  dados jsonb,
  salvo_em timestamptz not null default now()
);
create index if not exists lojas_historico_loja_idx on public.lojas_historico (loja_id, id desc);
alter table public.lojas_historico enable row level security;
drop policy if exists "ver o proprio historico" on public.lojas_historico;
create policy "ver o proprio historico" on public.lojas_historico for select to authenticated using (auth.uid() = loja_id);
grant select on table public.lojas_historico to authenticated;
create or replace function public.guardar_historico_loja() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.dados is distinct from new.dados and not exists (
    select 1 from public.lojas_historico
    where loja_id = old.id and salvo_em > now() - interval '1 hour'
  ) then
    insert into public.lojas_historico (loja_id, versao, dados) values (old.id, old.versao, old.dados);
    delete from public.lojas_historico
    where loja_id = old.id
      and id not in (select id from public.lojas_historico where loja_id = old.id order by id desc limit 48);
  end if;
  return new;
end $$;
drop trigger if exists lojas_guardar_historico on public.lojas;
create trigger lojas_guardar_historico before update on public.lojas
  for each row execute function public.guardar_historico_loja();
