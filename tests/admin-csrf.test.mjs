import assert from "node:assert/strict";
import test from "node:test";
import { requisicaoDaMesmaOrigem } from "../lib/admin-csrf.ts";

const url = "https://reservafacil.example/api/admin/salas";

test("aceita mutações da mesma origem", () => {
  assert.equal(requisicaoDaMesmaOrigem({ url, headers: new Headers({ origin: "https://reservafacil.example" }) }), true);
});

test("recusa origem externa, subdomínio diferente, origem inválida e ausência de Origin", () => {
  for (const origin of [
    "https://atacante.example",
    "https://sub.reservafacil.example",
    "not-an-origin",
  ]) {
    assert.equal(requisicaoDaMesmaOrigem({ url, headers: new Headers({ origin }) }), false);
  }
  assert.equal(requisicaoDaMesmaOrigem({ url, headers: new Headers() }), false);
});
