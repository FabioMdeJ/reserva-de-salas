import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../app/api/admin/logout/route.ts";

function requisicao(origin = "http://localhost:3000") {
  return {
    url: "http://localhost:3000/api/admin/logout",
    headers: new Headers({ origin }),
  };
}

test("logout encerra a sessão do navegador expirando o cookie HttpOnly", async () => {
  const resposta = await POST(requisicao());
  const cookie = resposta.headers.get("set-cookie") ?? "";

  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { sucesso: true });
  assert.match(cookie, /reserva_admin_session=/);
  assert.match(cookie, /Max-Age=0/i);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Path=\//i);
});

test("logout recusa chamadas de outra origem e preserva a sessão", async () => {
  const resposta = await POST(requisicao("https://origem-externa.example"));

  assert.equal(resposta.status, 403);
  assert.equal(resposta.headers.get("set-cookie"), null);
});
