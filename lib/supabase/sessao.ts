import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/** Formato dos cookies que o Supabase pede para gravar. */
type CookieParaGravar = { name: string; value: string; options?: CookieOptions };

/**
 * Renova o cookie de sessão a cada request e barra rotas privadas.
 * Sem isto a sessão expira e o usuário cai no login no meio do turno.
 */
export async function atualizarSessao(request: NextRequest) {
  let resposta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(paraGravar: CookieParaGravar[]) {
          paraGravar.forEach(({ name, value }) => request.cookies.set(name, value));
          resposta = NextResponse.next({ request });
          paraGravar.forEach(({ name, value, options }) =>
            resposta.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getUser() valida o token no servidor. getSession() apenas lê o
  // cookie e pode ser forjado — por isso não serve para autorizar.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const caminho = request.nextUrl.pathname;
  const publica = caminho === '/login' || caminho.startsWith('/auth');

  if (!user && !publica) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('proximo', caminho);
    return NextResponse.redirect(url);
  }

  if (user && caminho === '/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/apontar';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return resposta;
}
