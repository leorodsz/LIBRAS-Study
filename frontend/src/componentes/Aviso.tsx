import type { ReactNode } from "react";

interface Props {
  tipo: "erro" | "sucesso" | "informacao";
  children: ReactNode;
  aoFechar?: () => void;
}

const PREFIXO = { erro: "Erro", sucesso: "Tudo certo", informacao: "Aviso" };

/** Mensagem visual, sempre com texto além da cor, anunciada a leitores de tela. */
export function Aviso({ tipo, children, aoFechar }: Props) {
  return (
    <div className={`aviso aviso--${tipo}`} role={tipo === "erro" ? "alert" : "status"}>
      <p>
        <strong>{PREFIXO[tipo]}:</strong> {children}
      </p>
      {aoFechar && (
        <button type="button" className="aviso__fechar" onClick={aoFechar}>
          Fechar
        </button>
      )}
    </div>
  );
}
