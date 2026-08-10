'use server';

import { revalidatePath } from 'next/cache';
import { clienteAdmin, exigirAdmin } from '@/lib/supabase/admin';
import { clienteServidor } from '@/lib/supabase/servidor';

export type Retorno = { ok: boolean; mensagem: string };

const PAPEIS = ['operacao', 'coordenador', 'leitura', 'admin'] as const;
type Papel = (typeof PAPEIS)[number];

/** Regras mínimas de senha. O Supabase aceita 6; 10 é mais razoável. */
function senhaFraca(senha: string): string | null {
  if (senha.length < 10) return 'A senha precisa de pelo menos 10 caracteres.';
  if (!/[A-Za-z]/.test(senha) || !/[0-9]/.test(senha)) {
    return 'A senha precisa misturar letras e números.';
  }
  return null;
}

export async function criarUsuario(_anterior: Retorno | null, form: FormData): Promise<Retorno> {
  const guarda = await exigirAdmin();
  if (!guarda.ok) return { ok: false, mensagem: guarda.mensagem };

  const email = String(form.get('email') || '').trim().toLowerCase();
  const senha = String(form.get('senha') || '');
  const nome = String(form.get('nome') || '').trim();
  const papel = String(form.get('papel') || 'operacao') as Papel;
  const criarTecnico = form.get('criar_tecnico') === 'sim';

  if (!email || !email.includes('@')) return { ok: false, mensagem: 'Informe um e-mail válido.' };
  if (!nome) return { ok: false, mensagem: 'Informe o nome da pessoa.' };
  if (!PAPEIS.includes(papel)) return { ok: false, mensagem: 'Papel inválido.' };

  const problema = senhaFraca(senha);
  if (problema) return { ok: false, mensagem: problema };

  const admin = clienteAdmin();

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true, // sem isso a pessoa precisa clicar num link de confirmação
    user_metadata: { nome, papel },
  });

  if (error) {
    const jaExiste = /already|registered|exists/i.test(error.message);
    return {
      ok: false,
      mensagem: jaExiste ? 'Já existe uma conta com esse e-mail.' : error.message,
    };
  }

  // O trigger trg_novo_usuario cria o perfil, mas o papel vindo do
  // metadata só é aplicado na criação. Garantir aqui evita depender
  // da ordem de execução.
  if (data.user) {
    await admin.from('perfis').update({ nome, papel }).eq('id', data.user.id);
  }

  if (criarTecnico) {
    // Ignora conflito: a pessoa pode já existir como técnico.
    await admin.from('tecnicos').upsert({ nome }, { onConflict: 'nome' });
  }

  revalidatePath('/usuarios');
  return { ok: true, mensagem: `Conta criada para ${nome}. Entregue a senha pessoalmente.` };
}

export async function trocarSenha(_anterior: Retorno | null, form: FormData): Promise<Retorno> {
  const guarda = await exigirAdmin();
  if (!guarda.ok) return { ok: false, mensagem: guarda.mensagem };

  const id = String(form.get('id') || '');
  const senha = String(form.get('senha') || '');
  if (!id) return { ok: false, mensagem: 'Usuário não identificado.' };

  const problema = senhaFraca(senha);
  if (problema) return { ok: false, mensagem: problema };

  const { error } = await clienteAdmin().auth.admin.updateUserById(id, { password: senha });
  if (error) return { ok: false, mensagem: error.message };

  revalidatePath('/usuarios');
  return { ok: true, mensagem: 'Senha alterada. A pessoa continua logada nas sessões abertas.' };
}

export async function alterarPapel(form: FormData): Promise<void> {
  const guarda = await exigirAdmin();
  if (!guarda.ok) return;

  const id = String(form.get('id') || '');
  const papel = String(form.get('papel') || '') as Papel;
  if (!id || !PAPEIS.includes(papel)) return;

  // Trava de segurança: não deixar o sistema ficar sem administrador.
  if (papel !== 'admin') {
    const supabase = await clienteServidor();
    const { count } = await supabase
      .from('perfis')
      .select('id', { count: 'exact', head: true })
      .eq('papel', 'admin')
      .eq('ativo', true);

    const { data: alvo } = await supabase.from('perfis').select('papel').eq('id', id).single();
    if (alvo?.papel === 'admin' && (count ?? 0) <= 1) return;
  }

  await clienteAdmin().from('perfis').update({ papel }).eq('id', id);
  revalidatePath('/usuarios');
}

/**
 * Bloquear é preferível a excluir: os registros gravados por esta
 * conta continuam referenciando o perfil. Excluir quebraria o
 * histórico; bloquear encerra o acesso e preserva a trilha.
 */
export async function alternarAcesso(form: FormData): Promise<void> {
  const guarda = await exigirAdmin();
  if (!guarda.ok) return;

  const id = String(form.get('id') || '');
  const bloquear = form.get('bloquear') === 'sim';
  if (!id) return;

  if (id === guarda.user.id) return; // ninguém se bloqueia

  if (bloquear) {
    const supabase = await clienteServidor();
    const { count } = await supabase
      .from('perfis')
      .select('id', { count: 'exact', head: true })
      .eq('papel', 'admin')
      .eq('ativo', true);
    const { data: alvo } = await supabase.from('perfis').select('papel').eq('id', id).single();
    if (alvo?.papel === 'admin' && (count ?? 0) <= 1) return;
  }

  const admin = clienteAdmin();
  await admin.auth.admin.updateUserById(id, {
    ban_duration: bloquear ? '876000h' : 'none', // ~100 anos ou liberado
  });
  await admin.from('perfis').update({ ativo: !bloquear }).eq('id', id);

  revalidatePath('/usuarios');
}
