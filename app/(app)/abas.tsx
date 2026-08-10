'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const BASE = [
  { href: '/apontar', rot: 'Novo apontamento' },
  { href: '/painel', rot: 'Painel' },
  { href: '/registros', rot: 'Apontamentos' },
  { href: '/pendencias', rot: 'Pendências', badge: true },
  { href: '/equipamentos', rot: 'Equipamentos' },
  { href: '/cadastros', rot: 'Cadastros' },
];

export default function Abas({ pendentes, admin }: { pendentes: number; admin: boolean }) {
  const atual = usePathname();
  const itens = admin ? [...BASE, { href: '/usuarios', rot: 'Usuários' }] : BASE;

  return (
    <nav className="abas">
      {itens.map((i) => (
        <Link key={i.href} href={i.href}
              aria-current={atual.startsWith(i.href) ? 'page' : undefined}>
          {i.rot}
          {'badge' in i && i.badge && pendentes > 0 && <span className="badge">{pendentes}</span>}
        </Link>
      ))}
    </nav>
  );
}
