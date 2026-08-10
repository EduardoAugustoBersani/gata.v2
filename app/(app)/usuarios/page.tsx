import { redirect } from 'next/navigation';
import { clienteServidor } from '@/lib/supabase/servidor';
import { clienteAdmin } from '@/lib/supabase/admin';
import { dataLonga } from '@/lib/tempo';
import { alterarPapel, alternarAcesso } from './acoes';
import FormNovoUsuario from './form-novo';
import FormSenha from './form-senha';

export const metadata = { title: 'Usuários · GATA' };
export const dynamic = 'force-dynamic';

const PAPEL_ROTULO: Record<string, string> = {
  admin: 'Administrador',
  coordenador: 'Coordenador',
  operacao: 'Operação',
  leitura: 'Somente leitura',
};

export default async function Usuarios() {
  const supabase = await clienteServidor();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: meuPerfil } = await supabase
    .from('perfis').select('papel').eq('id', user.id).single();

  // Barreira de servidor. Esconder a aba na navegação não é controle
  // de acesso — quem souber a URL entra do mesmo jeito.
  if (meuPerfil?.papel !== 'admin') {
    return (
      <div className="aviso-nota">
        <b>Área restrita.</b> Só contas com papel <i>administrador</i> gerenciam usuários.
        Fale com quem administra a plataforma.
      </div>
    );
  }

  const admin = clienteAdmin();
  const [{ data: lista }, { data: perfis }] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
    supabase.from('perfis').select('id, nome, papel, ativo'),
  ]);

  const porId = new Map((perfis ?? []).map((p) => [p.id, p]));

  const usuarios = (lista?.users ?? [])
    .map((u) => ({
      id: u.id,
      email: u.email ?? '—',
      criado: u.created_at,
      ultimoAcesso: u.last_sign_in_at,
      bloqueado: Boolean((u as { banned_until?: string }).banned_until),
      perfil: porId.get(u.id),
    }))
    .sort((a, b) => (a.email > b.email ? 1 : -1));

  const admins = usuarios.filter((u) => u.perfil?.papel === 'admin' && !u.bloqueado).length;

  return (
    <>
      <div className="aviso-info">
        <b>Como as senhas funcionam aqui.</b> Elas ficam em <code>auth.users</code>, com hash
        bcrypt gerenciado pelo Supabase. Nem esta tela nem o banco conseguem exibir a senha de
        alguém — só substituí-la. Por isso, ao criar uma conta, entregue a senha pessoalmente
        e peça que a pessoa troque no primeiro acesso.
      </div>

      <div className="kpis">
        <div className="kpi">
          <span className="lbl">Contas</span>
          <div className="v">{usuarios.length}</div>
        </div>
        <div className="kpi">
          <span className="lbl">Administradores</span>
          <div className="v">{admins}</div>
        </div>
        <div className="kpi am">
          <span className="lbl">Bloqueadas</span>
          <div className="v">{usuarios.filter((u) => u.bloqueado).length}</div>
        </div>
      </div>

      <FormNovoUsuario />

      <div className="cartao">
        <h2>Contas cadastradas</h2>
        <p className="cap">
          Bloquear encerra o acesso e preserva o histórico. Excluir quebraria os registros
          gravados pela conta, então não existe esse botão.
        </p>

        <div className="tabela-caixa" style={{ marginBottom: 0 }}>
          <table>
            <thead>
              <tr>
                <th>E-mail</th><th>Nome</th><th>Papel</th><th>Situação</th>
                <th>Último acesso</th><th>Criada em</th><th>Senha</th><th></th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => {
                const ehEu = u.id === user.id;
                const ultimoAdmin = u.perfil?.papel === 'admin' && admins <= 1;
                return (
                  <tr key={u.id}>
                    <td className="mono">
                      {u.email}
                      {ehEu && <> <span className="selo vd">você</span></>}
                    </td>
                    <td>{u.perfil?.nome ?? '—'}</td>
                    <td>
                      <form action={alterarPapel} style={{ display: 'flex', gap: 6 }}>
                        <input type="hidden" name="id" value={u.id} />
                        <select name="papel" defaultValue={u.perfil?.papel ?? 'operacao'}
                                disabled={ultimoAdmin}
                                style={{ width: 'auto', padding: '5px 8px', fontSize: 12 }}>
                          {Object.entries(PAPEL_ROTULO).map(([v, r]) => (
                            <option key={v} value={v}>{r}</option>
                          ))}
                        </select>
                        <button className="btn min" type="submit" disabled={ultimoAdmin}>
                          Salvar
                        </button>
                      </form>
                      {ultimoAdmin && (
                        <div className="dica">Único administrador ativo — papel travado.</div>
                      )}
                    </td>
                    <td>
                      {u.bloqueado
                        ? <span className="selo al">bloqueada</span>
                        : <span className="selo vd">ativa</span>}
                    </td>
                    <td className="mono">
                      {u.ultimoAcesso
                        ? dataLonga(u.ultimoAcesso.slice(0, 10))
                        : <span style={{ color: 'var(--tinta2)' }}>nunca entrou</span>}
                    </td>
                    <td className="mono">{dataLonga(u.criado.slice(0, 10))}</td>
                    <td><FormSenha id={u.id} email={u.email} /></td>
                    <td>
                      {!ehEu && !ultimoAdmin && (
                        <form action={alternarAcesso}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="bloquear" value={u.bloqueado ? 'nao' : 'sim'} />
                          <button className={u.bloqueado ? 'btn min' : 'btn min perigo'} type="submit">
                            {u.bloqueado ? 'Liberar' : 'Bloquear'}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="aviso-nota">
        <b>Uma conta por pessoa vale o esforço.</b> Com login compartilhado, o
        <code> log_alteracoes</code> registra sempre a mesma conta, e a saída de qualquer
        pessoa obriga a trocar a senha de todo mundo. Criando uma conta por técnico aqui e
        preenchendo <code>tecnicos.usuario_id</code>, o seletor &ldquo;Apontando como&rdquo;
        deixa de ser necessário e a trilha passa a ser individual.
      </div>
    </>
  );
}
