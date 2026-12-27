/** O texto só aparece depois de um instante (CSS), para não piscar à toa. */
export function Carregando({ texto }: { texto: string }) {
  return (
    <div className="carregando" role="status">
      <span className="carregando__giro" aria-hidden="true" />
      {texto}
    </div>
  );
}
