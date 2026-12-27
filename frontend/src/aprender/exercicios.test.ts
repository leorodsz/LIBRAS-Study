import { describe, expect, it } from "vitest";
import { LICOES } from "../testes/trilhaFalsa";
import { andar, comecar, terminou, type Andamento } from "./andamento";
import { montarExercicios, sinaisDo, usaCamera, type Exercicio } from "./exercicios";
import { montarTrilha, proximaLicao, sinaisParaRevisar } from "./trilha";
import { SEM_PROGRESSO } from "../testes/trilhaFalsa";

/** Sorteio previsível, diferente para cada semente. */
function sorteio(semente: number) {
  let n = semente;
  return () => (n = (n * 16807 + 11) % 2147483647) / 2147483647;
}
const montar = (indice: number, semente = 1) =>
  montarExercicios(LICOES[indice]!, LICOES, sorteio(semente))!;
const tipos = (exercicios: Exercicio[]) => exercicios.map(({ tipo }) => tipo);

describe("montarExercicios", () => {
  it("apresenta sinais novos, pergunta e só então liga a câmera", () => {
    expect(tipos(montar(0))).toEqual([
      ...["conhecer", "qualSinal", "conhecer", "qualSinal"],
      ...["qualDesenho", "qualDesenho"],
      ...["fazer", "fazer", "fazer", "fazer"],
    ]);
  });

  it("na revisão não apresenta de novo o que já foi visto", () => {
    expect(tipos(montar(2))).toEqual([
      ...["qualSinal", "qualDesenho", "qualSinal", "qualDesenho"],
      ...["fazer", "fazer", "fazer", "fazer"],
    ]);
  });

  it("nas palavras, primeiro lê e depois soletra", () => {
    expect(tipos(montar(3))).toEqual(["lerPalavra", "lerPalavra", "soletrar", "soletrar"]);
  });

  it.each(LICOES.map((licao, i) => [licao.id, i] as const))(
    "%s: vale para qualquer sorteio",
    (_id, indice) => {
      for (let semente = 1; semente <= 200; semente++) {
        const exercicios = montar(indice, semente);
        // A API exige resultado de todos os sinais da lição.
        const avaliados = new Set(exercicios.flatMap(sinaisDo).map(({ id }) => id));
        expect([...avaliados].sort()).toEqual([...LICOES[indice]!.sinais].sort());

        for (const exercicio of exercicios) {
          if (!("opcoes" in exercicio)) continue;
          const certa = exercicio.tipo === "lerPalavra" ? exercicio.palavra.texto : exercicio.sinal;
          expect(exercicio.opcoes).toHaveLength(4);
          expect(new Set<unknown>(exercicio.opcoes).size).toBe(4);
          expect(exercicio.opcoes).toContain(certa);
        }
        // Dois pedidos iguais seguidos na câmera contariam o mesmo gesto duas vezes.
        const naCamera = exercicios
          .filter(usaCamera)
          .flatMap((e) => (e.tipo === "soletrar" ? e.palavra.sinais : [e.sinal]));
        naCamera.forEach((sinal, i) => expect(sinal).not.toBe(naCamera[i + 1]));
      }
    },
  );

  it("não monta uma lição com sinal que este site não conhece", () => {
    const nova = { ...LICOES[0]!, sinais: ["a", "z"] };
    expect(montarExercicios(nova, [nova])).toBeNull();
  });
});

describe("andamento", () => {
  const acertar = (a: Andamento) => andar(a, { tipo: "terminar", acertou: true });
  const errar = (a: Andamento) => andar(a, { tipo: "terminar", acertou: false });

  it("pergunta errada volta antes da câmera e não conta duas vezes", () => {
    let atual = acertar(comecar(montar(0)));
    const errada = atual.passos[1]!.exercicio;
    atual = errar(atual);
    expect(atual.passos).toHaveLength(11);
    const volta = atual.passos.findIndex(({ repetido }) => repetido);
    expect(atual.passos[volta]!.exercicio).toBe(errada);
    expect(usaCamera(atual.passos[volta + 1]!.exercicio)).toBe(true);

    while (!terminou(atual)) atual = acertar(atual);
    expect(atual.resultados).toHaveLength(8);
    expect(atual.resultados.filter(({ acertou }) => !acertou)).toHaveLength(1);
  });

  it("errar a mesma pergunta de novo faz ela voltar até acertar", () => {
    let atual = comecar(montar(2).slice(0, 1));
    atual = errar(errar(errar(atual)));
    expect(terminou(atual)).toBe(false);
    atual = acertar(atual);
    expect(terminou(atual)).toBe(true);
    expect(atual.resultados).toEqual([{ sinal: atual.resultados[0]!.sinal, acertou: false }]);
  });

  it("pular na câmera não prende a pessoa", () => {
    let atual = comecar(montar(0).filter(usaCamera));
    for (let i = 0; i < 4; i++) atual = errar(atual);
    expect(terminou(atual)).toBe(true);
  });

  it("sem câmera, o que falta vira pergunta sobre os mesmos sinais", () => {
    for (const indice of [0, 2, 3]) {
      const antes = comecar(montar(indice));
      const depois = andar(antes, { tipo: "semCamera", licoes: LICOES });
      expect(depois.passos.some(({ exercicio }) => usaCamera(exercicio))).toBe(false);
      expect(depois.passos.map(({ exercicio }) => sinaisDo(exercicio))).toEqual(
        antes.passos.map(({ exercicio }) => sinaisDo(exercicio)),
      );
    }
  });
});

describe("trilha", () => {
  const situacoes = (concluidas: string[]) =>
    montarTrilha(LICOES, concluidas).flatMap(({ licoes }) => licoes.map((l) => l.situacao));

  it("abre uma lição por vez", () => {
    expect(situacoes([])).toEqual(["atual", "bloqueada", "bloqueada", "bloqueada"]);
    expect(situacoes(["letras-a-l"])).toEqual(["concluida", "atual", "bloqueada", "bloqueada"]);
    expect(situacoes(LICOES.map(({ id }) => id))).toEqual(Array(4).fill("concluida"));
  });

  it("agrupa por unidade e sabe qual é a próxima", () => {
    expect(montarTrilha(LICOES, []).map(({ licoes }) => licoes.length)).toEqual([3, 1]);
    expect(proximaLicao(LICOES, "letras-a-l")?.id).toBe("letras-i-o");
    expect(proximaLicao(LICOES, "palavras")).toBeNull();
    expect(proximaLicao(LICOES, "nao-existe")).toBeNull();
  });

  it("sugere revisar os três sinais com mais erros, do pior para o melhor", () => {
    const sinais = [
      { sinal: "a", acertos: 9, erros: 1 },
      { sinal: "l", acertos: 1, erros: 1 },
      { sinal: "e", acertos: 0, erros: 2 },
      { sinal: "o", acertos: 3, erros: 1 },
      { sinal: "i", acertos: 2, erros: 1 },
      { sinal: "sinal-antigo", acertos: 0, erros: 5 },
    ];
    const ids = sinaisParaRevisar({ ...SEM_PROGRESSO, sinais }).map(({ id }) => id);
    expect(ids).toEqual(["e", "l", "i"]);
  });
});
