import { useEffect, useRef, type ReactNode } from "react";

/**
 * Recebe o foco quando o exercício aparece: o anterior some da tela, e sem isso
 * quem usa teclado ou leitor de tela perderia o lugar.
 */
export function TituloDoExercicio({ children }: { children: ReactNode }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <h2 ref={titulo} tabIndex={-1} className="exercicio__titulo">
      {children}
    </h2>
  );
}
