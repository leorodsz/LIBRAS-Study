import { Aviso } from "./Aviso";
import { Botao } from "./Botao";

export function FalhaAoCarregar(props: { mensagem: string; aoTentarDeNovo: () => void }) {
  return (
    <div className="pagina pagina--estreita">
      <h1>Não deu para abrir esta página</h1>
      <Aviso tipo="erro">{props.mensagem}</Aviso>
      <Botao onClick={props.aoTentarDeNovo}>Tentar de novo</Botao>
    </div>
  );
}
