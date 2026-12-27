import { lerUrlDaApi } from "./urlDaApi";

/** Prefixo de todas as chamadas à API. Vem só de VITE_API_URL. */
export const URL_DA_API = lerUrlDaApi(import.meta.env.VITE_API_URL).base;
