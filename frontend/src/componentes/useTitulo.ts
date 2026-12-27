import { useEffect } from "react";

/** Título da aba. Leitores de tela o anunciam quando a página muda. */
export function useTitulo(titulo: string): void {
  useEffect(() => {
    document.title = `${titulo} | LibrasStudy`;
  }, [titulo]);
}
