import type { ButtonHTMLAttributes, MouseEvent } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: "principal" | "secundario" | "perigo";
  /** Texto exibido enquanto a ação está em andamento; null quando não está. */
  ocupado?: string | null;
}

export function Botao({
  variante = "principal",
  ocupado = null,
  type = "button",
  className = "",
  children,
  onClick,
  ...resto
}: Props) {
  // Usamos aria-disabled em vez de disabled para o teclado não perder o foco.
  function aoClicar(evento: MouseEvent<HTMLButtonElement>) {
    if (ocupado) evento.preventDefault();
    else onClick?.(evento);
  }
  return (
    <button
      {...resto}
      type={type}
      className={`botao botao--${variante} ${className}`}
      aria-disabled={ocupado ? true : undefined}
      onClick={aoClicar}
    >
      {ocupado ?? children}
    </button>
  );
}
