import { Route, Routes } from "react-router";
import { Layout } from "./componentes/Layout";
import { Cadastro } from "./paginas/Cadastro";
import { Inicio } from "./paginas/Inicio";
import { Login } from "./paginas/Login";
import { MinhaConta } from "./paginas/MinhaConta";
import { NaoEncontrada } from "./paginas/NaoEncontrada";
import { Pratica } from "./paginas/Pratica";
import { RotaProtegida } from "./sessao/RotaProtegida";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        {/* A prática não exige login: quem quer só experimentar entra direto. */}
        <Route path="praticar" element={<Pratica />} />
        <Route path="cadastro" element={<Cadastro />} />
        <Route path="entrar" element={<Login />} />
        <Route element={<RotaProtegida />}>
          <Route path="conta" element={<MinhaConta />} />
        </Route>
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}
