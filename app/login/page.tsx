import { redirect } from 'next/navigation';
import { clienteServidor } from '@/lib/supabase/servidor';

export const metadata = { title: 'Entrar · GATA' };

async function entrar(formData: FormData) {
  'use server';

  const email = String(formData.get('email') || '').trim().toLowerCase();
  const senha = String(formData.get('senha') || '');
  const proximo = String(formData.get('proximo') || '/apontar');

  if (!email || !senha) {
    redirect('/login?erro=vazio');
  }

  const supabase = await clienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });

  if (error) {
    // Mensagem genérica de propósito: dizer "usuário existe, senha
    // errada" entrega qual e-mail é válido para quem estiver testando.
    redirect('/login?erro=credencial');
  }

  redirect(proximo.startsWith('/') ? proximo : '/apontar');
}

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; proximo?: string }>;
}) {
  const { erro, proximo } = await searchParams;

  const mensagem =
    erro === 'credencial'
      ? 'E-mail ou senha incorretos.'
      : erro === 'vazio'
        ? 'Preencha e-mail e senha.'
        : null;

  return (
    <div className="login">
      <div className="login-lado">
        <p className="eyebrow">Premier Pet · Uso interno</p>

        <div className="bloco-marca">
          <h1 className="sigla">GATA</h1>
          <p className="sigla-extenso">Gestão de Atividades do Time de Automação</p>
          <hr className="sigla-regua" />
          <p className="sigla-nota">
            Atendimentos, paradas de máquina e melhorias — com tempo de técnico e tempo
            de produção contados separadamente.
          </p>
        </div>

        <p className="rodape-login">Acesso restrito ao time de automação</p>
      </div>

      <div className="login-form">
        <form className="login-caixa" action={entrar}>
          <h1>Entrar</h1>
          <p className="sub">Conta do time de automação.</p>

          {mensagem && <div className="aviso-erro">{mensagem}</div>}

          <input type="hidden" name="proximo" value={proximo || '/apontar'} />

          <div className="campo">
            <label className="lbl" htmlFor="email">E-mail</label>
            <input id="email" name="email" type="email" autoComplete="username"
                   required placeholder="ta.do@premierpet.com.br" />
          </div>

          <div className="campo">
            <label className="lbl" htmlFor="senha">Senha</label>
            <input id="senha" name="senha" type="password" autoComplete="current-password"
                   required placeholder="••••••••" />
          </div>

          <button className="btn pri larga" type="submit">Entrar</button>
        </form>
      </div>
    </div>
  );
}
