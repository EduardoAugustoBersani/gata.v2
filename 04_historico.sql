-- ═══════════════════════════════════════════════════════════════════
--  04 · IMPORTAÇÃO DO HISTÓRICO
--  4.397 atendimentos de 26/02/2025 a 06/08/2026, vindos da planilha.
--
--  Rodar DEPOIS de 01, 02 e 03, e depois de subir o CSV
--  (Table Editor → stage_atendimentos → Import data from CSV).
--
--  ── DECISÃO IMPORTANTE ──────────────────────────────────────────
--  A planilha antiga tem UMA coluna de duração. Ela não distingue
--  tempo de técnico de tempo de máquina parada.
--
--  Por isso, o histórico entra assim:
--    · a duração antiga vira TEMPO DE ATIVIDADE
--    · parada_em e retomada_em ficam NULOS
--    · tempo_parada_min, sendo coluna calculada, também fica nulo
--
--  Consequência prática: MTTR, tempo de resposta e disponibilidade
--  só passam a existir a partir da virada. É deliberado. Preencher
--  esses campos com a duração da atividade daria números plausíveis
--  e errados — e basta uma reunião com a produção para o indicador
--  perder credibilidade de vez.
--
--  O que o histórico ENTREGA: volume de atendimentos, horas de
--  trabalho, distribuição por área e equipamento, % de emergencial,
--  e a contagem de quantas vezes cada máquina parou.
-- ═══════════════════════════════════════════════════════════════════


-- ── 0. Tabela de pouso ────────────────────────────────────────────
-- Os nomes das colunas batem com o cabeçalho do CSV, então o import
-- do Supabase mapeia sozinho. Rode este bloco ANTES de importar.

drop table if exists stage_atendimentos;
create table stage_atendimentos (
  data          date,
  hora          time,
  duracao_min   int,
  tipo          text,
  area          text,
  linha         text,
  equip         text,
  tecnico       text,
  parou_maquina text,   -- 'sim', 'nao' ou vazio
  sintoma       text,
  descricao     text,
  pendencia     text,
  os            text
);
-- Sem RLS o import pela interface falha.
alter table stage_atendimentos enable row level security;
create policy stage_uso on stage_atendimentos for all to authenticated
  using (true) with check (true);


-- ── 1. Marcar a origem de cada registro ───────────────────────────
-- Sem isto não há como separar "não parou" de "não sabemos se parou",
-- e todo relatório futuro herda a ambiguidade da planilha.

create type origem_registro as enum ('sistema','historico');

alter table atendimentos
  add column if not exists origem origem_registro not null default 'sistema',
  -- true nos 1.203 registros em que o campo de indisponibilidade
  -- ficou em branco na planilha
  add column if not exists parada_incerta boolean not null default false;

-- O histórico tem parada conhecida mas sem horário. A regra original
-- exigia horário sempre que parou_maquina fosse verdadeiro; agora ela
-- vale só para registros criados pelo sistema.
alter table atendimentos drop constraint if exists ck_parou_tem_hora;
alter table atendimentos add constraint ck_parou_tem_hora
  check (origem = 'historico' or not parou_maquina or parada_em is not null);

create index if not exists idx_atend_origem on atendimentos (origem);


-- ── 2. Conferir a carga do CSV ────────────────────────────────────
select count(*) as linhas_no_stage from stage_atendimentos;
-- Esperado: 4397. Se vier 0, o CSV não foi importado ainda.


-- ── 3. Completar os cadastros com o que só existe no histórico ────

-- Técnicos que aparecem na planilha e ainda não estão cadastrados.
insert into tecnicos (nome)
select distinct trim(tecnico) from stage_atendimentos
 where coalesce(trim(tecnico),'') <> ''
   and trim(tecnico) not in (select nome from tecnicos)
on conflict (nome) do nothing;

-- Técnico genérico para os 4 registros sem responsável na planilha.
insert into tecnicos (nome, ativo) values ('Não informado', false)
on conflict (nome) do nothing;

-- Linhas do histórico. Entram como 'pendente': são 194 grafias para
-- algo em torno de 45 linhas reais, e a coordenação vai fundir depois
-- pela aba Cadastros.
insert into linhas (area_id, nome, origem, revisao)
select distinct a.id, upper(trim(s.linha)),
       'usuario'::origem_cadastro, 'pendente'::revisao_cadastro
  from stage_atendimentos s
  join areas a on a.nome = s.area
 where coalesce(trim(s.linha),'') <> ''
   and not exists (
     select 1 from linhas l
      where l.area_id = a.id and upper(l.nome) = upper(trim(s.linha)))
on conflict (area_id, nome) do nothing;

-- Equipamentos do histórico, mesma lógica (640 grafias).
insert into equipamentos (area_id, nome, origem, revisao)
select distinct a.id, upper(trim(s.equip)),
       'usuario'::origem_cadastro, 'pendente'::revisao_cadastro
  from stage_atendimentos s
  join areas a on a.nome = s.area
 where coalesce(trim(s.equip),'') <> ''
   and not exists (
     select 1 from equipamentos e
      where e.area_id = a.id and upper(e.nome) = upper(trim(s.equip)))
on conflict (area_id, nome) do nothing;


-- ── 4. Importar os atendimentos ───────────────────────────────────

with conta as (
  select p.id from perfis p join auth.users u on u.id = p.id
   where p.papel = 'admin' order by p.criado_em limit 1
),
preparado as (
  select
    -- Timestamp no fuso da fábrica. Se o término ficou antes do
    -- início, o atendimento atravessou a meia-noite.
    (s.data + s.hora) at time zone 'America/Sao_Paulo' as inicio_em,
    case when s.duracao_min is not null
         then ((s.data + s.hora) at time zone 'America/Sao_Paulo')
              + make_interval(mins => s.duracao_min) end as fim_em,
    -- O import do CSV traz célula vazia como NULL, e NULL = 'sim'
    -- devolve NULL, não false. Sem o coalesce a coluna não-nula quebra.
    coalesce(s.parou_maquina, '') = 'sim'                      as parou,
    coalesce(s.parou_maquina, '') not in ('sim', 'nao')        as incerta,
    t.id  as tipo_id,
    ar.id as area_id,
    l.id  as linha_id,
    e.id  as equipamento_id,
    coalesce(nullif(trim(s.sintoma), ''), 'Não informado na planilha') as sintoma,
    nullif(trim(s.descricao), '') as descricao,
    nullif(trim(s.os), '')        as os,
    nullif(trim(s.pendencia), '') as pendencia,
    coalesce(tec.id, (select id from tecnicos where nome = 'Não informado')) as tecnico_id,
    (select id from conta) as conta_id
  from stage_atendimentos s
  join tipos_atividade t on t.nome = s.tipo
  join areas ar          on ar.nome = s.area
  left join linhas l       on l.area_id = ar.id and upper(l.nome) = upper(trim(s.linha))
  left join equipamentos e on e.area_id = ar.id and upper(e.nome) = upper(trim(s.equip))
  left join tecnicos tec   on tec.nome = trim(s.tecnico)
  where s.data is not null and s.hora is not null
)
insert into atendimentos (
  inicio_em, fim_em, parou_maquina, parada_em, retomada_em, sistema_parada,
  tipo_id, area_id, linha_id, equipamento_id, sintoma, descricao, os, status,
  apontado_por, conta_id, origem, parada_incerta
)
select
  p.inicio_em, p.fim_em, p.parou,
  null, null,                            -- horário de parada não existe no histórico
  case when p.parou then 'pendente' else 'nenhum' end::sistema_parada,
  p.tipo_id, p.area_id, p.linha_id, p.equipamento_id,
  p.sintoma, p.descricao, p.os,
  case when p.os is not null then 'fechada' else 'sem_os' end::status_os,
  p.tecnico_id, p.conta_id, 'historico'::origem_registro, p.incerta
from preparado p;


-- ── 5. Pendências que vieram como texto solto ─────────────────────
insert into pendencias (atendimento_id, descricao, responsavel_id, status)
select a.id, trim(s.pendencia), a.apontado_por, 'aberta'::status_pendencia
  from stage_atendimentos s
  join areas ar on ar.nome = s.area
  join atendimentos a
    on a.origem = 'historico'
   and a.area_id = ar.id
   and a.inicio_em = (s.data + s.hora) at time zone 'America/Sao_Paulo'
   and a.sintoma = coalesce(nullif(trim(s.sintoma), ''), 'Não informado na planilha')
 where coalesce(trim(s.pendencia), '') <> ''
   and upper(trim(s.pendencia)) not in ('FECHADA','SOLICITADO','EM ANDAMENTO','ABERTA');


-- ── 6. Conferência ────────────────────────────────────────────────

select origem,
       count(*)                                    as registros,
       round(sum(tempo_atividade_min)/60.0)        as horas_atividade,
       count(*) filter (where parou_maquina)       as com_parada,
       count(*) filter (where parada_incerta)      as parada_incerta,
       count(*) filter (where tempo_parada_min is not null) as com_tempo_de_parada,
       min(data) as de, max(data) as ate
  from atendimentos group by origem;

-- Esperado no histórico: ~4.397 registros, ~7.100 h de atividade,
-- 895 com parada, 1.203 incertos, e ZERO com tempo de parada — que é
-- justamente o ponto: esse número só passa a existir agora.

select count(*) as equipamentos_a_revisar from equipamentos where revisao = 'pendente';
select count(*) as linhas_a_revisar       from linhas       where revisao = 'pendente';


-- ── 7. Limpeza ────────────────────────────────────────────────────
-- Só depois de conferir os números acima:
-- drop table stage_atendimentos;


-- ═══════════════════════════════════════════════════════════════════
--  PASSO A PASSO
--
--  1. SQL Editor → cole e rode as seções 0 e 1 deste arquivo
--     (até a linha do índice idx_atend_origem).
--
--  2. Table Editor → tabela stage_atendimentos → botão Insert →
--     "Import data from CSV" → escolha historico_TA.csv.
--     O separador é ponto e vírgula (;). Se a tela pedir, confirme.
--
--  3. Volte ao SQL Editor e rode da seção 2 até a 6.
--
--  4. Confira os números da seção 6 antes de apagar o stage.
--
--  Se algo sair errado, dá para desfazer só o histórico sem tocar no
--  que o time já apontou:
--
--    delete from atendimentos where origem = 'historico';
--    delete from linhas       where revisao = 'pendente' and origem = 'usuario';
--    delete from equipamentos where revisao = 'pendente' and origem = 'usuario';
-- ═══════════════════════════════════════════════════════════════════
