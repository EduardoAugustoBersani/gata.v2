import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';

/** Formato dos cookies que o Supabase pede para gravar. */
type CookieParaGravar = { name: string; value: string; options?: CookieOptions };

/**
 * Cliente Supabase para Server Components, Route Handlers e Server Actions.
 * No Next 15 `cookies()` é assíncrono, por isso a função é async.
 */
export async function clienteServidor() {
  const jar = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return jar.getAll();
        },
        setAll(paraGravar: CookieParaGravar[]) {
          try {
            paraGravar.forEach(({ name, value, options }) =>
              jar.set(name, value, options),
            );
          } catch {
            // Server Component não pode gravar cookie. O middleware
            // já renova a sessão, então ignorar aqui é seguro.
          }
        },
      },
    },
  );
}
