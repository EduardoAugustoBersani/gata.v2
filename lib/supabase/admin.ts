import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { clienteServidor } from './servidor';

/**
 * ⚠️ Cliente com service_role key.
 *
 * Esta chave IGNORA todo o RLS. Ela existe só para operações que a
 * API pública não permite — criar usuário, trocar senha, listar
 * auth.users.
 *
 * Três regras que não se negociam:
 *   1. A variável NÃO tem prefixo NEXT_PUBLIC_. Se tivesse, o Next
 *      embutiria a chave no bundle do navegador e qualquer pessoa
 *      teria acesso total ao banco.
 *   2. O import 'server-only' faz o build QUEBRAR se algum Client
 *      Component importar este arquivo por engano. É proposital.
 *   3. Toda função que usa este cliente precisa chamar
 *      exigirAdmin() antes. Sem RLS para segurar, a checagem de
 *      permissão é responsabilidade nossa.
 */
export function clienteAdmin() {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!chave) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY não configurada. ' +
        'Defina em .env.local (local) e nas Environment Variables da Vercel.',
    );
  }

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, chave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Confirma que quem está pedindo é administrador.
 * Usa o cliente normal (com RLS e sessão do usuário), nunca o admin —
 * perguntar ao cliente admin "quem sou eu" não faria sentido, ele é
 * sempre onipotente.
 */
export async function exigirAdmin() {
  const supabase = await clienteServidor();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, mensagem: 'Sessão expirada. Entre de novo.' };

  const { data: perfil } = await supabase
    .from('perfis')
    .select('papel, nome')
    .eq('id', user.id)
    .single();

  if (perfil?.papel !== 'admin') {
    return { ok: false as const, mensagem: 'Apenas administradores podem fazer isso.' };
  }

  return { ok: true as const, user, perfil };
}
