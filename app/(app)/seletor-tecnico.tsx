'use client';

import { useEffect, useState } from 'react';
import type { Tecnico } from '@/lib/tipos';

export const COOKIE_TECNICO = 'ta_tecnico';

/**
 * A conta de acesso é única para o time inteiro. Se "quem apontou"
 * viesse do usuário autenticado, todo registro teria o mesmo nome e a
 * rastreabilidade morreria. Então a pessoa se identifica aqui, e a
 * escolha fica num cookie de um ano — trocar leva um clique.
 */
export default function SeletorTecnico({ tecnicos }: { tecnicos: Tecnico[] }) {
  const [id, setId] = useState('');

  useEffect(() => {
    const atual = document.cookie
      .split('; ')
      .find((c) => c.startsWith(`${COOKIE_TECNICO}=`))
      ?.split('=')[1];
    if (atual) setId(atual);
  }, []);

  function trocar(valor: string) {
    setId(valor);
    document.cookie = `${COOKIE_TECNICO}=${valor}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  }

  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span className="lbl" style={{ color: '#8FA0AE' }}>Apontando como</span>
      <select value={id} onChange={(e) => trocar(e.target.value)}
              style={{ width: 'auto', padding: '6px 9px', fontSize: 13 }}>
        <option value="">Selecione…</option>
        {tecnicos.map((t) => (
          <option key={t.id} value={t.id}>{t.nome}</option>
        ))}
      </select>
    </label>
  );
}
