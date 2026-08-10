import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { clienteServidor } from '@/lib/supabase/servidor';
import Abas from './abas';
import SeletorTecnico from './seletor-tecnico';

export default async function LayoutApp({ children }: { children: ReactNode }) {
  const supabase = await clienteServidor();

  // getUser() valida o token contra o servidor do Supabase.
  // getSession() só lê o cookie e pode ser forjado — não serve aqui.
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: perfil }, { data: tecnicos }, { count: pendentes }] = await Promise.all([
    supabase.from('perfis').select('nome, papel').eq('id', user.id).single(),
    supabase.from('tecnicos').select('id, nome, ativo').eq('ativo', true).order('nome'),
    supabase.from('pendencias').select('id', { count: 'exact', head: true }).eq('status', 'aberta'),
  ]);

  const admin = perfil?.papel === 'admin';

  return (
    <>
      <header className="topo">
        <div className="topo-linha">
          <div className="marca">
            <span className="sig">GATA</span>
            <div className="titulo">Apontamento de atividades</div>
          </div>

          <div className="conta">
            <SeletorTecnico tecnicos={tecnicos ?? []} />
            <div className="nome">
              <b>{perfil?.nome ?? user.email}</b>
              <span>{admin ? 'administrador' : (perfil?.papel ?? 'operação')}</span>
            </div>
            <form action="/auth/sair" method="post">
              <button className="btn" type="submit">Sair</button>
            </form>
          </div>
        </div>

        <Abas pendentes={pendentes ?? 0} admin={admin} />
      </header>

      <main>{children}</main>
    </>
  );
}
