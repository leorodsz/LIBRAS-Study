// As mesmas regras da API (backend/services), repetidas aqui só para avisar
// antes de enviar. Quem decide de verdade é a API.

const MAXIMO_DO_NOME = 100;
const MINIMO_DA_SENHA = 8;
const MAXIMO_DA_SENHA_EM_BYTES = 72;

export type Problema = string | undefined;

export function validarNome(nome: string): Problema {
  const limpo = nome.trim();
  if (!limpo) return "Digite seu nome.";
  if ([...limpo].length > MAXIMO_DO_NOME) {
    return `Use no máximo ${MAXIMO_DO_NOME} caracteres no nome.`;
  }
  return undefined;
}

export function validarEmail(email: string): Problema {
  const limpo = email.trim();
  if (!limpo) return "Digite seu e-mail.";
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(limpo)) return "Digite um e-mail válido, como nome@exemplo.com.";
  return undefined;
}

export const DICA_DA_SENHA =
  "Pelo menos 8 caracteres e um símbolo, como ! ? @ # ou um ponto.";

export function validarSenhaNova(senha: string): Problema {
  // [...senha] conta caracteres como a pessoa vê: um emoji vale 1.
  if ([...senha].length < MINIMO_DA_SENHA) {
    return `A senha precisa ter pelo menos ${MINIMO_DA_SENHA} caracteres.`;
  }
  if (new TextEncoder().encode(senha).length > MAXIMO_DA_SENHA_EM_BYTES) {
    return "A senha é longa demais. Use até 72 caracteres (letras com acento e emojis contam mais).";
  }
  if (!/[^\p{L}\p{Nd}\s]/u.test(senha)) {
    return "A senha precisa ter pelo menos um símbolo, como ! ? @ # ou um ponto.";
  }
  return undefined;
}

export function validarSenhaAtual(senha: string): Problema {
  return senha ? undefined : "Digite sua senha atual.";
}

export function validarApelido(apelido: string): Problema {
  const limpo = apelido.trim();
  const tamanho = [...limpo].length;
  if (tamanho < 3 || tamanho > 20) return "Use de 3 a 20 caracteres no apelido.";
  if (!/^[\p{Script=Latin}0-9_-]+$/u.test(limpo)) {
    return "Use só letras, números, _ e - no apelido, sem espaços.";
  }
  if (!/\p{L}/u.test(limpo)) return "O apelido precisa ter pelo menos uma letra.";
  return undefined;
}
