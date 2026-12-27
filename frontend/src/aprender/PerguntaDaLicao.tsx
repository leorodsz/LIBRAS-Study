import { useState, type ReactNode } from "react";
import { Botao } from "../componentes/Botao";
import type { Sinal } from "../pratica/reconhecimento/sinais";
import type { Pergunta } from "./exercicios";
import { TituloDoExercicio } from "./TituloDoExercicio";

interface Props {
  pergunta: Pergunta;
  aoTerminar: (acertou: boolean) => void;
}

interface Opcao {
  chave: string;
  conteudo: ReactNode;
  certa: boolean;
}

/** Pergunta de múltipla escolha. A resposta aparece na hora, com a correção. */
export function PerguntaDaLicao({ pergunta, aoTerminar }: Props) {
  const [escolhida, setEscolhida] = useState<Opcao | null>(null);
  const comDesenhos = pergunta.tipo === "qualDesenho";

  return (
    <div className="exercicio">
      <TituloDoExercicio>{enunciado(pergunta)}</TituloDoExercicio>
      <Ilustracao pergunta={pergunta} />
      <ul className={`opcoes ${comDesenhos ? "opcoes--desenhos" : ""}`}>
        {montarOpcoes(pergunta).map((opcao) => (
          <li key={opcao.chave}>
            <button
              type="button"
              className={`opcao ${escolhida ? classeDaOpcao(opcao, escolhida) : ""}`}
              aria-disabled={escolhida ? true : undefined}
              onClick={() => !escolhida && setEscolhida(opcao)}
            >
              {opcao.conteudo}
            </button>
          </li>
        ))}
      </ul>
      <div role="status">
        {escolhida && (
          <div className={`correcao correcao--${escolhida.certa ? "certa" : "errada"}`}>
            <p>
              <strong>{escolhida.certa ? "Isso mesmo!" : "Ainda não."}</strong>{" "}
              {explicacao(pergunta, escolhida.certa)}
            </p>
          </div>
        )}
      </div>
      {escolhida && (
        // O foco vem para cá: com o teclado, é só apertar Enter para seguir.
        <Botao autoFocus onClick={() => aoTerminar(escolhida.certa)}>
          Continuar
        </Botao>
      )}
    </div>
  );
}

function enunciado(pergunta: Pergunta): string {
  switch (pergunta.tipo) {
    case "qualSinal":
      return "Que sinal é este?";
    case "qualDesenho":
      return `Qual destes é ${pergunta.sinal.nome}?`;
    case "lerPalavra":
      return "Que palavra está escrita?";
  }
}

function Ilustracao({ pergunta }: { pergunta: Pergunta }) {
  if (pergunta.tipo === "qualDesenho") return null;
  const sinais = pergunta.tipo === "qualSinal" ? [pergunta.sinal] : pergunta.palavra.sinais;
  return (
    <div className="ilustracao">
      {sinais.map((sinal, i) => (
        <img key={i} src={sinal.desenho} alt={descrever(sinal)} />
      ))}
    </div>
  );
}

/** Descreve a mão sem dizer o nome do sinal, que é a resposta. */
const descrever = (sinal: Sinal) => `Desenho de uma mão. ${sinal.comoFazer}`;

function montarOpcoes(pergunta: Pergunta): Opcao[] {
  if (pergunta.tipo === "lerPalavra") {
    return pergunta.opcoes.map((texto) => ({
      chave: texto,
      conteudo: texto,
      certa: texto === pergunta.palavra.texto,
    }));
  }
  return pergunta.opcoes.map((sinal) => ({
    chave: sinal.id,
    conteudo:
      pergunta.tipo === "qualSinal" ? (
        sinal.rotulo
      ) : (
        <img src={sinal.desenho} alt={descrever(sinal)} />
      ),
    certa: sinal === pergunta.sinal,
  }));
}

function classeDaOpcao(opcao: Opcao, escolhida: Opcao): string {
  if (opcao.certa) return "opcao--certa";
  return opcao.chave === escolhida.chave ? "opcao--errada" : "opcao--apagada";
}

function explicacao(pergunta: Pergunta, acertou: boolean): string {
  if (pergunta.tipo === "lerPalavra") {
    return acertou ? "" : `A palavra é ${pergunta.palavra.texto}. Ela volta daqui a pouco.`;
  }
  const { nome, comoFazer } = pergunta.sinal;
  if (acertou) return comoFazer;
  const correcao = pergunta.tipo === "qualSinal" ? `É ${nome}.` : `Veja ${nome} em destaque.`;
  return `${correcao} ${comoFazer} A pergunta volta daqui a pouco.`;
}
