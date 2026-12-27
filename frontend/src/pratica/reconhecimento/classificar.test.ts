import { describe, expect, it } from "vitest";
import { maoSintetica } from "../../testes/maoSintetica";
import { classificar, combina } from "./classificar";
import { medirForma, type Curva, type Dedo } from "./formaDaMao";
import { SINAIS, type IdDoSinal } from "./sinais";

// Ângulos próximos dos medidos em fotos reais: reto ~170°, fechado ~20°.
const RETO = 170;
const CURVO = 95;
const FECHADO = 20;

const angulos = (polegar: number, indicador: number, medio: number, anelar: number, minimo: number) => ({
  polegar,
  indicador,
  medio,
  anelar,
  minimo,
});

const MAOS: Record<IdDoSinal, Parameters<typeof maoSintetica>[0]> = {
  a: { dedos: angulos(RETO, FECHADO, FECHADO, FECHADO, FECHADO) },
  c: { dedos: angulos(150, CURVO, CURVO, CURVO, CURVO), abertura: 0.7 },
  e: { dedos: angulos(90, FECHADO, FECHADO, FECHADO, FECHADO), abertura: 0.2 },
  i: { dedos: angulos(90, FECHADO, FECHADO, FECHADO, RETO) },
  l: { dedos: angulos(RETO, RETO, FECHADO, FECHADO, FECHADO) },
  o: { dedos: angulos(140, CURVO, CURVO, CURVO, CURVO), abertura: 0.15 },
  "eu-te-amo": { dedos: angulos(RETO, RETO, FECHADO, FECHADO, RETO) },
  "de-boa": { dedos: angulos(RETO, FECHADO, FECHADO, FECHADO, RETO) },
};

describe("classificar", () => {
  const casos = Object.entries(MAOS);

  it.each(casos)("reconhece %s", (id, mao) => {
    expect(classificar(maoSintetica(mao))).toBe(id);
  });

  it.each(casos)("reconhece %s com a outra mão", (id, mao) => {
    expect(classificar(maoSintetica({ ...mao, espelhada: true }))).toBe(id);
  });

  it.each(casos)("reconhece %s com a mão um pouco inclinada", (id, mao) => {
    expect(classificar(maoSintetica({ ...mao, rotacao: 30 }))).toBe(id);
    expect(classificar(maoSintetica({ ...mao, rotacao: -30 }))).toBe(id);
  });

  it.each(casos)("ignora %s com a mão deitada ou de cabeça para baixo", (_id, mao) => {
    expect(classificar(maoSintetica({ ...mao, rotacao: 90 }))).toBeNull();
    expect(classificar(maoSintetica({ ...mao, rotacao: 180 }))).toBeNull();
  });

  it.each([
    ["mão aberta", angulos(RETO, RETO, RETO, RETO, RETO)],
    ["só o indicador", angulos(100, RETO, FECHADO, FECHADO, FECHADO)],
    ["indicador e médio (V)", angulos(120, RETO, RETO, FECHADO, FECHADO)],
  ])("não inventa resultado para %s", (_nome, dedos) => {
    expect(classificar(maoSintetica({ dedos }))).toBeNull();
  });

  it("na dúvida entre O e C, não responde", () => {
    const dedos = angulos(145, CURVO, CURVO, CURVO, CURVO);
    expect(classificar(maoSintetica({ dedos, abertura: 0.4 }))).toBeNull();
  });

  it("recusa uma quantidade errada de pontos", () => {
    expect(() => classificar([])).toThrow(/21 pontos/);
  });
});

describe("regras dos sinais", () => {
  it("nenhuma mão combina com dois sinais ao mesmo tempo", () => {
    const curvas: Curva[] = ["esticado", "meioDobrado", "dobrado"];
    const nomes: Dedo[] = ["polegar", "indicador", "medio", "anelar", "minimo"];
    for (let combinacao = 0; combinacao < 3 ** 5; combinacao++) {
      const dedos = Object.fromEntries(
        nomes.map((nome, i) => [nome, curvas[Math.floor(combinacao / 3 ** i) % 3]]),
      ) as Record<Dedo, Curva>;
      for (const aberturaDasPontas of [0.1, 0.4, 0.8]) {
        const forma = { dedos, emPe: true, aberturaDasPontas };
        const combinam = SINAIS.filter((sinal) => combina(forma, sinal.regra));
        expect(combinam.length).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("medirForma", () => {
  it("mede dedos, posição e abertura", () => {
    const forma = medirForma(maoSintetica(MAOS.c));
    expect(forma.dedos).toEqual({
      polegar: "esticado",
      indicador: "meioDobrado",
      medio: "meioDobrado",
      anelar: "meioDobrado",
      minimo: "meioDobrado",
    });
    expect(forma.emPe).toBe(true);
    expect(forma.aberturaDasPontas).toBeCloseTo(0.7);
  });
});
