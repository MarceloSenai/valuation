// Valuation Game · servidor (Express). Monta as rotas do rosto e serve o jogo estático.
// Uso: ROSTO_URL=http://rosto:8000 ROSTO_CHAVE=<32 bytes hex ou base64> DATABASE_URL=<postgres> npm start
// Sem ROSTO_URL/ROSTO_CHAVE/DATABASE_URL o servidor sobe, mas o login por rosto fica
// indisponível (503) e o jogo segue só com o e-mail — nada de segredo vai para os arquivos estáticos.
import "dotenv/config";
import express from "express";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { rotasRosto, rostoDescricao } from "./rosto.js";

const app = express();
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";

app.use(rotasRosto);
// Mesma função que roda na Vercel (game/api/jogo.js): conta, partidas e rosto no banco.
// Sem DATABASE_URL ela responde {banco:false} e o jogo fica no modo local.
const { default: jogo } = await import("../game/api/jogo.js");
app.post("/api/jogo", express.json({ limit: "32kb" }), jogo);

// O jogo estático (game/) — mesma origem do backend, sem CORS.
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "game");
app.use(express.static(raiz, { maxAge: "1h" }));

app.get("/api/saude", (_req, res) => res.json({ ok: true, rosto: rostoDescricao() }));

app.listen(PORT, HOST, () => {
  console.log(`[valuation] ouvindo em http://${HOST}:${PORT} · rosto: ${rostoDescricao()}`);
});
