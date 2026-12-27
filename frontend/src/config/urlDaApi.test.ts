import { describe, expect, it } from "vitest";
import { lerUrlDaApi } from "./urlDaApi";

describe("lerUrlDaApi", () => {
  it.each([undefined, "", "  "])("usa /api quando não há valor (%j)", (valor) => {
    expect(lerUrlDaApi(valor)).toEqual({ base: "/api", origemExterna: null });
  });

  it("aceita outro endereço com https e informa a origem para a CSP", () => {
    expect(lerUrlDaApi("https://api.exemplo.com/v1/")).toEqual({
      base: "https://api.exemplo.com/v1",
      origemExterna: "https://api.exemplo.com",
    });
  });

  it("aceita http só em localhost", () => {
    expect(lerUrlDaApi("http://localhost:8080").origemExterna).toBe("http://localhost:8080");
    expect(() => lerUrlDaApi("http://api.exemplo.com")).toThrow(/https/);
  });

  it.each(["//outro-site.com", "javascript:alert(1)", "api"])("recusa %s", (valor) => {
    expect(() => lerUrlDaApi(valor)).toThrow();
  });
});
