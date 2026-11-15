import { iniciarMercadoPagoSimulado } from "./mercadopago-simulado";

// Sobe o Mercado Pago simulado antes dos testes e derruba no fim.
export default async function globalSetup() {
  const servidor = await iniciarMercadoPagoSimulado();
  return () => new Promise<void>((ok) => servidor.close(() => ok()));
}
