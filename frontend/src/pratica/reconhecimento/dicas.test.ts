import { describe, expect, it } from "vitest";
import { maoSintetica } from "../../testes/maoSintetica";
import { classificar } from "./classificar";
import { dicaPara } from "./dicas";
import { SINAIS, buscarSinal, type IdDoSinal } from "./sinais";

const [RETO, CURVO, FECHADO] = [170, 95, 20];
type Angulos = [polegar: number, indicador: number, medio: number, anelar: number, minimo: number];

const mao = ([polegar, indicador, medio, anelar, minimo]: Angulos, abertura = 1, rotacao = 0) =>
  maoSintetica({ dedos: { polegar, indicador, medio, anelar, minimo }, abertura, rotacao });

describe("dicaPara", () => {
  it.each<[string, IdDoSinal, Angulos, number, string]>([
    ["A com o polegar dobrado", "a", [90, FECHADO, FECHADO, FECHADO, FECHADO], 1, "Estique o polegar."],
    ["L sem o indicador", "l", [RETO, FECHADO, FECHADO, FECHADO, FECHADO], 1, "Estique o indicador."],
    ["A com a mão aberta", "a", [RETO, RETO, RETO, RETO, RETO], 1, "Feche bem os quatro dedos, menos o polegar."],
    ["C com os dedos retos", "c", [150, RETO, RETO, RETO, RETO], 1, "Dobre os quatro dedos, menos o polegar."],
    ["C com dois dedos fechados", "c", [150, CURVO, CURVO, FECHADO, FECHADO], 0.8, "Abra um pouco o anelar e o mínimo."],
    ["O com as pontas longe", "o", [140, CURVO, CURVO, CURVO, CURVO], 0.8, "Encoste a ponta do indicador na ponta do polegar."],
    ["C com as pontas juntas", "c", [140, CURVO, CURVO, CURVO, CURVO], 0.1, "Afaste o polegar do indicador."],
    ["Eu te amo com três dedos errados", "eu-te-amo", [RETO, FECHADO, RETO, RETO, RETO], 1, "Dobre o médio e o anelar."],
  ])("%s", (_nome, sinal, angulos, abertura, dica) => {
    expect(dicaPara(mao(angulos, abertura), buscarSinal(sinal))).toBe(dica);
  });

  it("primeiro pede para deixar a mão em pé", () => {
    const deitada = mao([RETO, FECHADO, FECHADO, FECHADO, FECHADO], 1, 90);
    expect(dicaPara(deitada, buscarSinal("a"))).toMatch(/mão em pé/);
  });

  // Dica e reconhecimento usam as mesmas regras e não podem se contradizer.
  it("só fica sem dica quando a mão é mesmo o sinal pedido", () => {
    const angulos = [RETO, CURVO, FECHADO];
    for (let n = 0; n < 3 ** 5; n++) {
      const dedos = [0, 1, 2, 3, 4].map((i) => angulos[Math.floor(n / 3 ** i) % 3]!) as Angulos;
      for (const abertura of [0.1, 0.4, 0.8]) {
        const pontos = mao(dedos, abertura);
        const reconhecido = classificar(pontos);
        for (const sinal of SINAIS) {
          expect(dicaPara(pontos, sinal) === null).toBe(reconhecido === sinal.id);
        }
      }
    }
  });
});
