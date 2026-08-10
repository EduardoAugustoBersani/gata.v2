import { redirect } from 'next/navigation';

/** A porta de entrada da plataforma é registrar um apontamento. */
export default function Inicio() {
  redirect('/apontar');
}
