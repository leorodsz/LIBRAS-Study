import { Route, Routes } from "react-router";
import { Layout } from "./componentes/Layout";
import { Aprender } from "./paginas/Aprender";
import { Cadastro } from "./paginas/Cadastro";
import { Inicio } from "./paginas/Inicio";
import { Licao } from "./paginas/Licao";
import { Login } from "./paginas/Login";
import { MinhaConta } from "./paginas/MinhaConta";
import { NaoEncontrada } from "./paginas/NaoEncontrada";
import { Pratica } from "./paginas/Pratica";
import { Ranking } from "./paginas/Ranking";
import { RotaProtegida } from "./sessao/RotaProtegida";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        {/* A trilha, a primeira lição e a prática não exigem login: quem quer só
            experimentar entra direto. */}
        <Route path="aprender" element={<Aprender />} />
        <Route path="aprender/:id" element={<Licao />} />
        <Route path="praticar" element={<Pratica />} />
        <Route path="cadastro" element={<Cadastro />} />
        <Route path="entrar" element={<Login />} />
        <Route element={<RotaProtegida />}>
          <Route path="ranking" element={<Ranking />} />
          <Route path="conta" element={<MinhaConta />} />
        </Route>
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}
