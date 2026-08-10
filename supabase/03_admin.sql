-- ═══════════════════════════════════════════════════════════════════
--  03 · ADMINISTRAÇÃO
--  Rodar depois de 01_esquema.sql e 02_seed.sql, e DEPOIS de criar a
--  conta ta.do@premierpet.com.br no painel do Supabase.
-- ═══════════════════════════════════════════════════════════════════

-- ── 1. Promover a conta do time a administradora ──────────────────
update perfis p
   set papel = 'admin',
       nome  = 'Administração TA'
  from auth.users u
 where u.id = p.id
   and u.email = 'ta.do@premierpet.com.br';

-- Confere. Deve devolver exatamente uma linha com papel = admin.
-- Se vier vazio, a conta ainda não foi criada em Authentication → Users.
select u.email, p.nome, p.papel
  from perfis p join auth.users u on u.id = p.id
 where p.papel = 'admin';


-- ── 2. Quem é admin ───────────────────────────────────────────────
create or replace function sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel = 'admin' from perfis where id = auth.uid()), false)
$$;


-- ── 3. Perfis: admin gerencia, todo mundo lê ──────────────────────
-- A criação da conta em si (e-mail e senha) acontece pela Admin API
-- do Supabase, com a service_role key, no servidor. Estas policies
-- cobrem só a parte de perfil: nome, papel, ativo.

drop policy if exists perfis_ler on perfis;
create policy perfis_ler   on perfis for select to authenticated using (esta_logado());
create policy perfis_admin on perfis for all    to authenticated
  using (sou_admin()) with check (sou_admin());


-- ── 4. Desativar em vez de apagar ─────────────────────────────────
-- Técnico que sai da empresa não pode ser removido: os atendimentos
-- dele apontam para o registro. Desativar tira das listas e preserva
-- o histórico.
create or replace function desativar_tecnico(p_id smallint)
returns void language sql security invoker as $$
  update tecnicos set ativo = false where id = p_id;
$$;


-- ── 5. Registro de acesso ─────────────────────────────────────────
-- Com conta compartilhada, saber QUANDO alguém entrou é o pouco de
-- rastreabilidade de acesso que sobra. A view lê de auth.users, que
-- não é exposta pela API — por isso a função é security definer e
-- checa o papel antes de devolver qualquer coisa.
create or replace function ultimos_acessos()
returns table (email text, ultimo_acesso timestamptz, criado_em timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not sou_admin() then
    raise exception 'Acesso restrito a administradores';
  end if;
  return query
    select u.email::text, u.last_sign_in_at, u.created_at
      from auth.users u
     order by u.last_sign_in_at desc nulls last;
end $$;

revoke all on function ultimos_acessos() from public;
grant execute on function ultimos_acessos() to authenticated;
