'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { clienteServidor } from '@/lib/supabase/servidor';
import { resolverHorarios, paraMinutos } from '@/lib/tempo';

export type Resultado = { ok: boolean; mensagem: string; protocolo?: string };

const COOKIE_TECNICO = 'ta_tecnico';

/**
 * Grava o atendimento.
 *
 * A validação vive aqui, no servidor, e não só no formulário: o
 * navegador é território do usuário e o HTML pode ser burlado. As
 * mesmas regras estão como CHECK no Postgres, que é a última linha.
 */
export async function salvarAtendimento(_anterior: Resultado | null, form: FormData): Promise<Resultado> {
  const supabase = await clienteServidor();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, mensagem: 'Sessão expirada. Entre de novo.' };

  const jar = await cookies();
  const tecnicoId = Number(jar.get(COOKIE_TECNICO)?.value || 0);
  if (!tecnicoId) {
    return { ok: false, mensagem: 'Escolha quem está apontando no topo da tela.' };
  }

  const t = (k: string) => String(form.get(k) || '').trim();
  const n = (k: string) => {
    const v = Number(form.get(k));
    return Number.isFinite(v) && v > 0 ? v : null;
  };

  const data = t('data');
  const inicio = t('inicio');
  const fim = t('fim') || null;
  const parou = t('parou') === 'sim';
  const parada = parou ? t('parada') || null : null;
  const retomada = parou ? t('retomada') || null : null;
  const sintoma = t('sintoma');
  const tipoId = n('tipo_id');
  const areaId = n('area_id');

  if (!data) return { ok: false, mensagem: 'Informe a data.' };
  if (!inicio) return { ok: false, mensagem: 'Informe o horário em que você começou.' };
  if (!tipoId) return { ok: false, mensagem: 'Escolha o tipo de atividade.' };
  if (!areaId) return { ok: false, mensagem: 'Escolha a área.' };
  if (!sintoma) return { ok: false, mensagem: 'Descreva o sintoma relatado.' };
  if (!form.get('parou')) return { ok: false, mensagem: 'Responda se a máquina parou.' };
  if (parou && !parada) return { ok: false, mensagem: 'Informe a hora em que a máquina parou.' };
  if (parou && !t('sistema_parada')) {
    return { ok: false, mensagem: 'Informe onde a parada foi lançada.' };
  }

  if (fim) {
    const d = (paraMinutos(fim)! - paraMinutos(inicio)! + 1440) % 1440;
    if (d === 0 || d > 960) {
      return { ok: false, mensagem: 'Duração da atividade fora do limite de 16 h. Confira os horários.' };
    }
  }

  // O tipo pode exigir OS. A regra é do cadastro, não do formulário.
  const { data: tipo } = await supabase
    .from('tipos_atividade').select('exige_os, nome').eq('id', tipoId).single();
  const os = t('os') || null;
  if (tipo?.exige_os && !os) {
    return { ok: false, mensagem: `${tipo.nome} exige número de OS.` };
  }

  const { inicioEm, fimEm, paradaEm, retomadaEm } = resolverHorarios({
    data, inicio, fim, parada, retomada,
  });

  const { data: novo, error } = await supabase
    .from('atendimentos')
    .insert({
      inicio_em: inicioEm,
      fim_em: fimEm,
      parou_maquina: parou,
      parada_em: paradaEm,
      retomada_em: retomadaEm,
      sistema_parada: parou ? t('sistema_parada') : 'nenhum',
      tipo_id: tipoId,
      area_id: areaId,
      linha_id: n('linha_id'),
      equipamento_id: n('equipamento_id'),
      sintoma,
      modo_id: n('modo_id'),
      causa_id: n('causa_id'),
      acao_id: n('acao_id'),
      componente: t('componente') || null,
      descricao: t('descricao') || null,
      reincidencia_de: t('reincidencia_de') || null,
      os,
      status: t('status') || 'sem_os',
      apontado_por: tecnicoId,
      conta_id: user.id,
    })
    .select('id, protocolo')
    .single();

  if (error || !novo) {
    return { ok: false, mensagem: `Não foi possível salvar: ${error?.message ?? 'erro desconhecido'}` };
  }

  // Técnicos que atenderam junto. Um registro, N pessoas — sem
  // duplicar a linha e sem contar as horas em dobro.
  const acompanhantes = form
    .getAll('tecnicos')
    .map((v) => Number(v))
    .filter((v) => v > 0 && v !== tecnicoId);

  if (acompanhantes.length) {
    await supabase.from('atendimento_tecnicos').insert(
      acompanhantes.map((id) => ({ atendimento_id: novo.id, tecnico_id: id })),
    );
  }

  const pendencia = t('pendencia');
  if (pendencia) {
    await supabase.from('pendencias').insert({
      atendimento_id: novo.id,
      descricao: pendencia,
      responsavel_id: n('pendencia_responsavel') ?? tecnicoId,
      prazo: t('pendencia_prazo') || null,
    });
  }

  revalidatePath('/registros');
  revalidatePath('/pendencias');
  revalidatePath('/equipamentos');

  return { ok: true, mensagem: 'Apontamento salvo.', protocolo: novo.protocolo };
}

/**
 * Cadastro rápido durante o apontamento.
 * Entra como 'pendente': se o técnico não puder criar o item que
 * falta, ele escolhe qualquer um da lista e a base suja do mesmo
 * jeito. Melhor deixar criar e revisar depois.
 */
export async function criarCadastro(
  tabela: 'areas' | 'linhas' | 'equipamentos',
  dados: { nome: string; area_id?: number; linha_id?: number | null; criticidade?: number },
): Promise<{ ok: boolean; id?: number; mensagem: string }> {
  const supabase = await clienteServidor();

  const nome = dados.nome.trim();
  if (!nome) return { ok: false, mensagem: 'Informe um nome.' };
  if (tabela !== 'areas' && !dados.area_id) {
    return { ok: false, mensagem: 'Escolha a área primeiro.' };
  }

  const registro: Record<string, unknown> = {
    nome,
    origem: 'usuario',
    revisao: 'pendente',
  };
  if (tabela !== 'areas') registro.area_id = dados.area_id;
  if (tabela === 'equipamentos') {
    registro.linha_id = dados.linha_id ?? null;
    registro.criticidade = dados.criticidade ?? 2;
  }

  const { data, error } = await supabase.from(tabela).insert(registro).select('id').single();

  if (error) {
    const duplicado = error.code === '23505';
    return {
      ok: false,
      mensagem: duplicado ? 'Já existe um item com esse nome.' : error.message,
    };
  }

  revalidatePath('/apontar');
  revalidatePath('/cadastros');
  return { ok: true, id: data.id, mensagem: 'Cadastrado. Entrou como pendente de revisão.' };
}

/** Sugere vínculo de reincidência: mesmo equipamento, mesmo modo, 30 dias. */
export async function buscarReincidencia(equipamentoId: number, modoId: number) {
  const supabase = await clienteServidor();
  const { data } = await supabase.rpc('possivel_reincidencia', {
    p_equip: equipamentoId,
    p_modo: modoId,
  });
  return (data?.[0] ?? null) as
    | { id: string; protocolo: string; data: string; sintoma: string; dias: number }
    | null;
}

/** Histórico curto do equipamento, mostrado antes de o técnico escrever. */
export async function historicoEquipamento(equipamentoId: number) {
  const supabase = await clienteServidor();
  const { data } = await supabase.rpc('historico_equipamento', {
    p_equip: equipamentoId,
    p_dias: 180,
  });
  return (data ?? []) as {
    id: string; protocolo: string; data: string;
    modo: string | null; sintoma: string; tempo_parada_min: number | null;
  }[];
}
