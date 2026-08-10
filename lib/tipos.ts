export type Tecnico = { id: number; nome: string; ativo: boolean };
export type Area = { id: number; nome: string; revisao?: string; ativo?: boolean };
export type Linha = { id: number; area_id: number; nome: string; revisao?: string; ativo?: boolean };
export type Equipamento = {
  id: number;
  area_id: number;
  linha_id: number | null;
  nome: string;
  criticidade: number;
  revisao?: string;
  ativo?: boolean;
  tag?: string | null;
};
export type TipoAtividade = {
  id: number;
  nome: string;
  cor: string;
  emergencia: boolean;
  exige_os: boolean;
};
export type ModoFalha = { id: number; categoria: string; nome: string };
export type Item = { id: number; nome: string };

export type Cadastros = {
  tecnicos: Tecnico[];
  areas: Area[];
  linhas: Linha[];
  equipamentos: Equipamento[];
  tipos: TipoAtividade[];
  modos: ModoFalha[];
  causas: Item[];
  acoes: Item[];
};

export type Atendimento = {
  id: string;
  protocolo: string;
  data: string;
  inicio_em: string;
  fim_em: string | null;
  tempo_atividade_min: number | null;
  parou_maquina: boolean;
  parada_em: string | null;
  retomada_em: string | null;
  tempo_parada_min: number | null;
  tempo_resposta_min: number | null;
  sistema_parada: string;
  tipo: string;
  tipo_cor: string;
  emergencia: boolean;
  area_id: number;
  area: string;
  linha: string | null;
  equipamento_id: number | null;
  equipamento: string | null;
  tag: string | null;
  criticidade: number | null;
  categoria_falha: string | null;
  modo_falha: string | null;
  causa: string | null;
  acao: string | null;
  componente: string | null;
  sintoma: string;
  descricao: string | null;
  os: string | null;
  status: string;
  reincidencia_de: string | null;
  reincidente: boolean;
  apontado_por: string;
  tecnicos: string | null;
  qtd_tecnicos: number;
};


export type PendenciaAberta = {
  id: string;
  descricao: string;
  prazo: string | null;
  protocolo: string;
  data_atendimento: string;
  area: string;
  linha: string | null;
  equipamento: string | null;
  responsavel: string | null;
  dias_em_aberto: number;
  situacao: string;
};

export type EquipamentoKPI = {
  id: number;
  equipamento: string;
  area: string;
  criticidade: number;
  atendimentos: number;
  falhas: number;
  reincidencias: number;
  horas_parada: number | null;
  mttr_min: number | null;
  resposta_media_min: number | null;
  horas_atividade: number | null;
  mtbf_dias: number | null;
  ultimo_atendimento: string | null;
};

export const STATUS_OS: Record<string, string> = {
  sem_os: 'Sem OS',
  aberta: 'Aberta',
  em_andamento: 'Em andamento',
  aguardando_pcm: 'Aguardando PCM',
  fechada: 'Fechada',
};

export const SISTEMA_PARADA: Record<string, string> = {
  nenhum: '—',
  pcfactory: 'PC Factory',
  prodwin: 'Prodwin',
  pendente: 'Não lançada',
};
