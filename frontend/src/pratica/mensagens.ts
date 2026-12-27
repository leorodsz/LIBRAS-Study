import type { CodigoDeFalha } from "./camera";
import { buscarSinal, type Sinal } from "./reconhecimento/sinais";
import type { Etapa, Percepcao } from "./usePratica";

export interface Retorno {
  tom: "neutro" | "ajuste" | "acerto";
  titulo: string;
  detalhe: string;
}

/** O que dizer à pessoa agora. Só texto: nada depende de som ou só de cor. */
export function montarRetorno(
  etapa: Etapa,
  percepcao: Percepcao,
  alvo: Sinal,
  dica = "",
): Retorno {
  switch (etapa) {
    case "desligada":
      return {
        tom: "neutro",
        titulo: "A câmera está desligada",
        detalhe: "Ligue a câmera para começar.",
      };
    case "pedindoCamera":
      return {
        tom: "neutro",
        titulo: "Aguardando a câmera",
        detalhe: "Se o navegador perguntar, clique em “Permitir”.",
      };
    case "carregandoModelo":
      return {
        tom: "neutro",
        titulo: "Preparando o reconhecimento",
        detalhe: "Na primeira vez pode demorar um pouco, dependendo da internet.",
      };
    case "ligada":
      return retornoDaMao(percepcao, alvo, dica);
  }
}

function retornoDaMao(percepcao: Percepcao, alvo: Sinal, dica: string): Retorno {
  if (percepcao === "semMao") {
    return {
      tom: "neutro",
      titulo: "Nenhuma mão na imagem",
      detalhe: "Mostre a mão inteira, de frente para a câmera e com boa luz.",
    };
  }
  if (percepcao === alvo.id) {
    return {
      tom: "acerto",
      titulo: `Isso! Parece ${alvo.nome}`,
      detalhe: "Segure um pouco para fixar ou passe para o próximo sinal.",
    };
  }
  if (percepcao === "maoSemSinal") {
    return {
      tom: "ajuste",
      titulo: "Mão encontrada, mas o sinal ainda não",
      detalhe: dica || `${alvo.comoFazer} Deixe a mão em pé.`,
    };
  }
  return {
    tom: "ajuste",
    titulo: `Parece ${buscarSinal(percepcao).nome}`,
    detalhe: `Você está treinando ${alvo.nome}. ${dica || alvo.comoFazer}`,
  };
}

interface TextoDeFalha {
  titulo: string;
  comoResolver: string;
}

export const TEXTO_DE_FALHA: Record<CodigoDeFalha, TextoDeFalha> = {
  SEM_SUPORTE: {
    titulo: "Este navegador não consegue usar a câmera aqui",
    comoResolver:
      "Use uma versão atual do Chrome, Edge, Firefox ou Safari e confira se o endereço começa com https://.",
  },
  PERMISSAO_NEGADA: {
    titulo: "A câmera está bloqueada para este site",
    comoResolver:
      "Clique no ícone ao lado do endereço do site, permita a câmera e tente de novo. Se não resolver, veja a permissão da câmera nas configurações do aparelho.",
  },
  CAMERA_AUSENTE: {
    titulo: "Não encontramos uma câmera",
    comoResolver: "Conecte uma câmera ou abra o site num celular e tente de novo.",
  },
  CAMERA_EM_USO: {
    titulo: "Outro programa pode estar usando a câmera",
    comoResolver: "Feche videochamadas e outras abas que usam a câmera e tente de novo.",
  },
  CAMERA_INTERROMPIDA: {
    titulo: "A câmera foi desligada",
    comoResolver: "Ela pode ter sido desconectada ou perdido a permissão. Confira e ligue de novo.",
  },
  RECONHECIMENTO_INDISPONIVEL: {
    titulo: "O reconhecimento não carregou",
    comoResolver:
      "Confira sua internet e tente de novo. Se continuar assim, tente outro navegador ou aparelho.",
  },
  FALHA_DESCONHECIDA: {
    titulo: "Não foi possível ligar a câmera",
    comoResolver: "Tente de novo. Se continuar assim, reinicie o navegador.",
  },
};
