import { ehObjeto, requisitar } from "./cliente";

export interface Usuario {
  id: number;
  nome: string;
  email: string;
}

export interface DadosDeCadastro {
  nome: string;
  email: string;
  password: string;
}

export interface DadosDePerfil {
  nome: string;
  email: string;
  /** Só é exigida pela API quando o e-mail muda. */
  currentPassword?: string;
}

function lerUsuario(dados: unknown): Usuario {
  const usuario = ehObjeto(dados) ? dados.user : null;
  if (
    !ehObjeto(usuario) ||
    typeof usuario.id !== "number" ||
    typeof usuario.nome !== "string" ||
    typeof usuario.email !== "string"
  ) {
    throw new Error("usuário fora do formato esperado");
  }
  return { id: usuario.id, nome: usuario.nome, email: usuario.email };
}

export const cadastrar = (dados: DadosDeCadastro) =>
  requisitar("POST", "/auth/register", { corpo: dados, ler: lerUsuario });

export const entrar = (email: string, password: string) =>
  requisitar("POST", "/auth/login", { corpo: { email, password }, ler: lerUsuario });

export const sair = () => requisitar("POST", "/auth/logout");

// Costuma ser a primeira chamada da visita. Em hospedagem gratuita a API "dorme"
// sem uso e leva quase um minuto para acordar, por isso o limite maior.
export const buscarUsuarioAtual = (sinal?: AbortSignal) =>
  requisitar("GET", "/me", { ler: lerUsuario, sinal, tempoLimiteMs: 60_000 });

export const atualizarPerfil = (dados: DadosDePerfil) =>
  requisitar("PUT", "/me", { corpo: dados, ler: lerUsuario });

export const trocarSenha = (currentPassword: string, newPassword: string) =>
  requisitar("PUT", "/me/password", { corpo: { currentPassword, newPassword } });

export const excluirConta = (currentPassword: string) =>
  requisitar("DELETE", "/me", { corpo: { currentPassword } });
