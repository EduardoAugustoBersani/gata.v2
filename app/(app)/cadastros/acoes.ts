'use server';

import { revalidatePath } from 'next/cache';
import { clienteServidor } from '@/lib/supabase/servidor';

export type Retorno = { ok: boolean; mensagem: string };

function limpar(v: FormDataEntryValue | null): string {
  return String(v || '').trim();
}

function erroAmigavel(codigo: string | undefined, mensagem: string, oQue: string): string {
  if (codigo === '23505') return `Já existe ${oQue} com esse nome.`;
  if (codigo === '42501') return 'Sem permissão para cadastrar. Verifique seu papel de acesso.';
  return mensagem;
}

/* ── LINHA ─────────────────────────────────────────────────────── */
export async function criarLinha(_ant: Retorno | null, form: FormData): Promise<Retorno> {
  const nome = limpar(form.get('nome'));
  const areaId = Number(form.get('area_id') || 0);

  if (!nome) return { ok: false, mensagem: 'Informe o nome da linha.' };
  if (!areaId) return { ok: false, mensagem: 'Escolha a área da linha.' };

  const supabase = await clienteServidor();
  const { error } = await supabase.from('linhas').insert({
    nome, area_id: areaId, origem: 'sistema', revisao: 'aprovado',
  });

  if (error) return { ok: false, mensagem: erroAmigavel(error.code, error.message, 'uma linha') };

  revalidatePath('/cadastros');
  revalidatePath('/apontar');
  return { ok: true, mensagem: `Linha "${nome}" cadastrada.` };
}

/* ── EQUIPAMENTO ───────────────────────────────────────────────── */
export async function criarEquipamento(_ant: Retorno | null, form: FormData): Promise<Retorno> {
  const nome = limpar(form.get('nome'));
  const areaId = Number(form.get('area_id') || 0);
  const linhaId = Number(form.get('linha_id') || 0) || null;
  const criticidade = Number(form.get('criticidade') || 2);
  const tag = limpar(form.get('tag')) || null;

  if (!nome) return { ok: false, mensagem: 'Informe o nome do equipamento.' };
  if (!areaId) return { ok: false, mensagem: 'Escolha a área do equipamento.' };

  const supabase = await clienteServidor();
  const { error } = await supabase.from('equipamentos').insert({
    nome, area_id: areaId, linha_id: linhaId, criticidade, tag,
    origem: 'sistema', revisao: 'aprovado',
  });

  if (error) return { ok: false, mensagem: erroAmigavel(error.code, error.message, 'um equipamento') };

  revalidatePath('/cadastros');
  revalidatePath('/apontar');
  revalidatePath('/equipamentos');
  return { ok: true, mensagem: `Equipamento "${nome}" cadastrado.` };
}

/* ── DEMAIS ITENS ──────────────────────────────────────────────── */
const SIMPLES = {
  area: { tabela: 'areas', oQue: 'uma área' },
  tecnico: { tabela: 'tecnicos', oQue: 'um técnico' },
  tipo: { tabela: 'tipos_atividade', oQue: 'um tipo' },
  modo: { tabela: 'modos_falha', oQue: 'um modo de falha' },
  causa: { tabela: 'causas_falha', oQue: 'uma causa' },
  acao: { tabela: 'acoes_manutencao', oQue: 'uma ação' },
} as const;

export async function criarItem(_ant: Retorno | null, form: FormData): Promise<Retorno> {
  const tipo = limpar(form.get('tipo')) as keyof typeof SIMPLES;
  const alvo = SIMPLES[tipo];
  const nome = limpar(form.get('nome'));

  if (!alvo) return { ok: false, mensagem: 'Escolha o que cadastrar.' };
  if (!nome) return { ok: false, mensagem: 'Informe o nome.' };

  const registro: Record<string, unknown> = { nome };

  if (tipo === 'tipo') {
    registro.emergencia = form.get('emergencia') === 'sim';
    registro.exige_os = form.get('exige_os') === 'sim';
    registro.cor = limpar(form.get('cor')) || '#5D4B8C';
  }
  if (tipo === 'modo') registro.categoria = limpar(form.get('categoria')) || 'Outros';
  if (tipo === 'tecnico') registro.matricula = limpar(form.get('matricula')) || null;

  const supabase = await clienteServidor();
  const { error } = await supabase.from(alvo.tabela).insert(registro);

  if (error) return { ok: false, mensagem: erroAmigavel(error.code, error.message, alvo.oQue) };

  revalidatePath('/cadastros');
  revalidatePath('/apontar');
  return { ok: true, mensagem: `"${nome}" cadastrado.` };
}

/* ── REVISÃO E ATIVAÇÃO ────────────────────────────────────────── */
export async function aprovarItem(form: FormData): Promise<void> {
  const tabela = limpar(form.get('tabela'));
  const id = Number(form.get('id') || 0);
  if (!['areas', 'linhas', 'equipamentos'].includes(tabela) || !id) return;

  const supabase = await clienteServidor();
  await supabase.from(tabela).update({ revisao: 'aprovado' }).eq('id', id);
  revalidatePath('/cadastros');
  revalidatePath('/apontar');
}

/**
 * Desativar, nunca excluir: os atendimentos apontam para o cadastro.
 * Excluir quebraria o histórico do equipamento.
 */
export async function alternarAtivo(form: FormData): Promise<void> {
  const tabela = limpar(form.get('tabela'));
  const id = Number(form.get('id') || 0);
  const ativar = form.get('ativar') === 'sim';

  const permitidas = ['areas', 'linhas', 'equipamentos', 'tipos_atividade', 'tecnicos'];
  if (!permitidas.includes(tabela) || !id) return;

  const supabase = await clienteServidor();
  await supabase.from(tabela).update({ ativo: ativar }).eq('id', id);

  revalidatePath('/cadastros');
  revalidatePath('/apontar');
}
