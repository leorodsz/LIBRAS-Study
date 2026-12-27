import { useId, useState, type InputHTMLAttributes } from "react";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "id" | "type"> {
  rotulo: string;
  tipo?: "text" | "email" | "password";
  valor: string;
  aoMudar: (valor: string) => void;
  erro?: string | undefined;
  dica?: string;
}

/** Campo de formulário com rótulo, dica e erro ligados para leitores de tela. */
export function Campo({ rotulo, tipo = "text", valor, aoMudar, erro, dica, ...resto }: Props) {
  const id = useId();
  const [senhaVisivel, setSenhaVisivel] = useState(false);
  const ehSenha = tipo === "password";
  const acaoDaSenha = senhaVisivel ? "Ocultar" : "Mostrar";
  const descricoes = [dica && `${id}-dica`, erro && `${id}-erro`].filter(Boolean).join(" ");

  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="campo__entrada">
        <input
          {...resto}
          id={id}
          type={ehSenha && senhaVisivel ? "text" : tipo}
          value={valor}
          onChange={(evento) => aoMudar(evento.target.value)}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricoes || undefined}
        />
        {ehSenha && (
          <button
            type="button"
            className="campo__mostrar"
            aria-label={`${acaoDaSenha} ${rotulo.toLowerCase()}`}
            onClick={() => setSenhaVisivel(!senhaVisivel)}
          >
            {acaoDaSenha}
          </button>
        )}
      </div>
      {dica && (
        <p id={`${id}-dica`} className="campo__dica">
          {dica}
        </p>
      )}
      {erro && (
        <p id={`${id}-erro`} className="campo__erro">
          {erro}
        </p>
      )}
    </div>
  );
}
