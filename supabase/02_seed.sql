-- ═══════════════════════════════════════════════════════════════════
--  CARGA INICIAL · rodar depois de 01_esquema.sql
--  Cadastros extraídos da aba DADOS da planilha, corrigidos e
--  desduplicados. Ajuste a lista de técnicos ao time atual.
-- ═══════════════════════════════════════════════════════════════════

insert into tecnicos (nome) values
  ('Anderson'), ('Caio'), ('Fabrício'), ('Maicon'), ('Rafael'), ('Tito');

insert into tipos_atividade (nome, cor, emergencia, exige_os, ordem) values
  ('Corretiva emergencial','#C4362A', true,  true,  10),
  ('Corretiva programada', '#C77C05', false, true,  20),
  ('Corretiva apoio',      '#1B7355', false, false, 30),
  ('Preventiva',           '#26788C', false, true,  40),
  ('Melhoria',             '#14507E', false, false, 50),
  ('Projeto',              '#5D4B8C', false, false, 60),
  ('Administrativo',       '#7A8794', false, false, 70),
  ('Checklist',            '#9AA5B1', false, false, 80);

insert into areas (nome, ordem) values
  ('Extrusão',10),('Ensaque',20),('Úmidos',30),('Farelos',40),('Utilidades',50),
  ('Cookies',60),('TA',70),('Manutenção',80),('Qualidade',90),('Logística',100),
  ('PCM',110),('TPM',120),('SESMT',130),('Treinamento',140),('Administrativo',150);

insert into modos_falha (categoria, nome) values
  ('Instrumentação','Leitura fora da faixa'),
  ('Instrumentação','Sensor sem sinal'),
  ('Instrumentação','Sensor descalibrado'),
  ('Instrumentação','Transmissor com falha'),
  ('Instrumentação','Detecção indevida'),
  ('Automação','CLP em falha'),
  ('Automação','Lógica travada / bloqueio ativo'),
  ('Automação','Supervisório fora do ar'),
  ('Automação','Parâmetro incorreto'),
  ('Automação','Falha de servo / posicionamento'),
  ('Elétrica','Inversor em falha'),
  ('Elétrica','Falta de comando / STO'),
  ('Elétrica','Queda de energia'),
  ('Elétrica','Disjuntor ou fusível atuado'),
  ('Rede','Perda de comunicação Profibus'),
  ('Rede','Perda de comunicação Ethernet/IP'),
  ('Rede','Equipamento sem IP / conflito'),
  ('Segurança','Chave de segurança atuada'),
  ('Segurança','Barreira de luz interrompida'),
  ('Mecânica','Desalinhamento / travamento'),
  ('Mecânica','Desgaste de componente'),
  ('Outros','Erro de operação'),
  ('Outros','Sem falha identificada');

insert into causas_falha (nome) values
  ('Cabo rompido ou mau contato'),('Componente eletrônico queimado'),
  ('Sujeira ou incrustação no sensor'),('Descalibração natural'),
  ('Ajuste de parâmetro indevido'),('Falha de energia externa'),
  ('Desgaste por tempo de uso'),('Vibração excessiva'),
  ('Umidade ou infiltração'),('Instalação inadequada'),
  ('Erro de operação'),('Falha de software / firmware'),
  ('Peça de reposição fora de especificação'),('Causa não identificada');

insert into acoes_manutencao (nome) values
  ('Reset / rearme'),('Ajuste de parâmetro'),('Calibração'),('Limpeza'),
  ('Reaperto / reconexão'),('Substituição de componente'),('Substituição de cabo'),
  ('Alteração de programa'),('Reinstalação de software'),
  ('Apoio a outra especialidade'),('Inspeção sem intervenção'),
  ('Encaminhado para terceiro / fabricante');

insert into linhas (area_id, nome)
select a.id, x.nome from areas a join (values
  ('Extrusão','L_1'),('Extrusão','L_2'),('Extrusão','L_3'),('Extrusão','L_4'),
  ('Extrusão','L_5'),('Extrusão','L_6'),('Extrusão','L_7'),
  ('Extrusão','Parque de tanques'),('Extrusão','Macro mistura'),('Extrusão','Matéria-prima'),
  ('Ensaque','Evo_1'),('Ensaque','Evo_2'),('Ensaque','Evo_3'),('Ensaque','Evo_4'),
  ('Ensaque','Evo_5'),('Ensaque','Evo_6'),('Ensaque','Payper'),('Ensaque','Payper_1'),
  ('Ensaque','Mecalux'),('Ensaque','Miniload'),('Ensaque','Gualapack'),
  ('Ensaque','Leepack_1_E'),('Ensaque','Leepack_2_E'),('Ensaque','Leepack_3_E'),
  ('Úmidos','Autoclave_1'),('Úmidos','Autoclave_2'),('Úmidos','Autoclave_3'),
  ('Úmidos','Autoclave_Piloto'),('Úmidos','Cozinha'),('Úmidos','Combipack'),
  ('Úmidos','Leepack_1_U'),('Úmidos','Leepack_2_U'),('Úmidos','Leepack_3_U'),
  ('Farelos','Produção'),('Farelos','Mine_1'),('Farelos','Mine_2'),
  ('Utilidades','Bremer_3'),('Utilidades','Bremer_4'),('Utilidades','ETE'),
  ('Utilidades','Pátio de cavacos'),
  ('Cookies','Leepack_1_B'),('Cookies','Produção biscoito'),
  ('TA','Bancada'),('TA','Rede industrial'),
  ('Administrativo','Sala de reunião'),('Administrativo','Escritório')
) as x(area, nome) on a.nome = x.area;

insert into equipamentos (area_id, nome, criticidade)
select a.id, x.nome, x.crit from areas a join (values
  ('Extrusão','Extrusora',1),('Extrusão','Secador',1),('Extrusão','Engordurador',2),
  ('Extrusão','Recobridor',2),('Extrusão','Resfriador',2),('Extrusão','Válvula rotativa',2),
  ('Extrusão','Filtros manga',3),('Extrusão','Moinho',1),('Extrusão','Balança mixer',2),
  ('Extrusão','Flowmeter',2),('Extrusão','Supervisório',1),('Extrusão','Apec',2),
  ('Ensaque','Ensacadora',1),('Ensaque','Paletizador',1),('Ensaque','Detector de metal',1),
  ('Ensaque','Balança Ishida',2),('Ensaque','CheckWeigher',2),('Ensaque','Datadora',3),
  ('Ensaque','Robô',1),('Ensaque','Leitor de código de barras',3),('Ensaque','Servo drive',1),
  ('Úmidos','Autoclave',1),('Úmidos','Masseira',2),('Úmidos','Multibelt',2),
  ('Úmidos','Robô delta',2),('Úmidos','Misturador cozinha',2),
  ('Farelos','Misturador',2),('Farelos','Rosca',2),('Farelos','Cablevey',2),
  ('Farelos','Header',2),('Farelos','Grade magnética',3),('Farelos','Rotor magnético',3),
  ('Farelos','Inversor',1),
  ('Utilidades','Caldeira',1),('Utilidades','Sonda de oxigênio',2),
  ('Utilidades','Sensor de nível',2),('Utilidades','Transmissor de pressão',2),
  ('Utilidades','Transmissor de temperatura',2),('Utilidades','Silos',3),
  ('Utilidades','Ciclone',3),('Utilidades','Exaustores',3),('Utilidades','Despoeiramento',3),
  ('Cookies','Balança Ishida',2),('Cookies','Ensacadora',1),('Cookies','Datadora',3),
  ('TA','CLP',1),('TA','Inversor',1),('TA','Rede de comunicação',1),
  ('TA','Chave de segurança',1),('TA','Barreira de luz',1),('TA','Servidor',2),
  ('TA','Unidade hidráulica',2),
  ('Manutenção','Apoio elétrica',3),('Manutenção','Apoio mecânica',3),
  ('Administrativo','Reunião',3),('Administrativo','Relatório',3),
  ('Administrativo','Treinamento',3)
) as x(area, nome, crit) on a.nome = x.area;


-- ═══ HISTÓRICO ═════════════════════════════════════════════════════
-- A importação dos 4.397 registros da planilha está em
-- 04_historico.sql, junto com o CSV historico_TA.csv.
