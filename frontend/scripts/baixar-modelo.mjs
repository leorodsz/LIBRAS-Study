// Baixa o modelo que encontra a mão na imagem (MediaPipe Hand Landmarker,
// licença Apache 2.0) para public/modelos/. O arquivo tem 7,8 MB, por isso não
// fica no Git. O endereço aponta para uma versão fixa e o SHA-256 garante que o
// arquivo é exatamente o que testamos: se mudar um byte, o script recusa.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ENDERECO =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const SHA256 = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1";
const DESTINO = fileURLToPath(new URL("../public/modelos/hand_landmarker.task", import.meta.url));
const TEMPO_LIMITE_MS = 120_000;

const calcularHash = (conteudo) => createHash("sha256").update(conteudo).digest("hex");

async function modeloJaBaixado() {
  try {
    return calcularHash(await readFile(DESTINO)) === SHA256;
  } catch {
    return false; // ainda não existe
  }
}

async function baixarModelo() {
  if (await modeloJaBaixado()) {
    console.log("Modelo já baixado e conferido.");
    return;
  }
  console.log("Baixando o modelo de reconhecimento (7,8 MB)...");
  const resposta = await fetch(ENDERECO, { signal: AbortSignal.timeout(TEMPO_LIMITE_MS) });
  if (!resposta.ok) {
    throw new Error(`o servidor respondeu ${resposta.status}`);
  }
  const conteudo = Buffer.from(await resposta.arrayBuffer());
  const hash = calcularHash(conteudo);
  if (hash !== SHA256) {
    throw new Error(`o arquivo não é o esperado (SHA-256 ${hash}); nada foi salvo`);
  }
  await mkdir(dirname(DESTINO), { recursive: true });
  await writeFile(DESTINO, conteudo);
  console.log("Modelo salvo em public/modelos/ e conferido.");
}

try {
  await baixarModelo();
} catch (erro) {
  console.error(`Não foi possível baixar o modelo: ${erro.message}`);
  process.exitCode = 1;
}
