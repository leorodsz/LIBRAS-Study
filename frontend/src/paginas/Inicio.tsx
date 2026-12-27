import { Link } from "react-router";
import { useTitulo } from "../componentes/useTitulo";
import { GESTOS, LETRAS, SINAIS, buscarSinal } from "../pratica/reconhecimento/sinais";
import { useSessao } from "../sessao/contexto";

const PRIMEIRA_PALAVRA = [buscarSinal("o"), buscarSinal("l"), buscarSinal("a")];

export function Inicio() {
  useTitulo("Aprenda sinais de LIBRAS com a câmera");
  const { estado } = useSessao();

  return (
    <>
      <section className="abertura">
        <div className="abertura__conteudo">
          <div className="abertura__texto">
            <h1>Aprenda sinais de LIBRAS com a câmera</h1>
            <p>
              Faça a letra com a mão e veja na hora se ela ficou parecida. É grátis, funciona no
              navegador e o vídeo não sai do seu aparelho.
            </p>
            <div className="acoes">
              <Link className="botao botao--destaque" to="/praticar">
                Começar a praticar
              </Link>
              {estado.situacao !== "autenticado" && (
                <Link className="botao botao--contorno" to="/cadastro">
                  Criar conta
                </Link>
              )}
            </div>
            <p className="abertura__nota">Não precisa de conta para praticar.</p>
          </div>
          <figure className="palavra">
            <div className="palavra__letras">
              {PRIMEIRA_PALAVRA.map((letra) => (
                <div key={letra.id} className="palavra__letra">
                  <img src={letra.desenho} alt={`Desenho da mão fazendo ${letra.nome}`} />
                  <span aria-hidden="true">{letra.rotulo}</span>
                </div>
              ))}
            </div>
            <figcaption>“Olá”, letra por letra: três das que já dá para treinar.</figcaption>
          </figure>
        </div>
      </section>

      <section className="secao" aria-labelledby="titulo-como">
        <h2 id="titulo-como">Como funciona</h2>
        <ol className="passos">
          <li>
            <h3>Escolha um sinal</h3>
            <p>Veja o desenho e leia como posicionar os dedos.</p>
          </li>
          <li>
            <h3>Ligue a câmera</h3>
            <p>Ela só liga quando você clica, e o navegador pede sua permissão antes.</p>
          </li>
          <li>
            <h3>Leia o retorno na tela</h3>
            <p>Um texto diz se a mão ficou parecida com o desenho. Nada depende de som.</p>
          </li>
        </ol>
      </section>

      <section className="secao secao--lilas" aria-labelledby="titulo-sinais">
        <h2 id="titulo-sinais">O que dá para treinar hoje</h2>
        <p>
          São {LETRAS.length} letras do alfabeto manual e {GESTOS.length} gestos conhecidos.
        </p>
        <ul className="sinais">
          {SINAIS.map((sinal) => (
            <li key={sinal.id}>
              <img src={sinal.desenho} alt="" loading="lazy" />
              {sinal.rotulo}
            </li>
          ))}
        </ul>
      </section>

      <section className="secao secao--dupla">
        <div>
          <h2>Seu vídeo fica com você</h2>
          <p>
            A imagem da câmera é analisada dentro do navegador. Nada é enviado, gravado ou visto por
            outra pessoa. Se você criar uma conta, guardamos seu nome, seu e-mail e uma versão
            protegida da senha, e você pode excluir a conta quando quiser.
          </p>
        </div>
        <div>
          <h2>Um projeto em construção</h2>
          <p>
            O LibrasStudy nasceu como TCC em 2024. O reconhecimento é experimental e os sinais ainda
            não foram revisados por pessoas fluentes em LIBRAS. Use como apoio, junto com aulas e
            com o contato com a comunidade surda.
          </p>
        </div>
      </section>
    </>
  );
}
