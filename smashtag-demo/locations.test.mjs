import assert from "node:assert/strict";
import test from "node:test";
import { filterLocations, LOCATIONS } from "./locations.mjs";

test("ricerca vuota restituisce una copia di tutte le sedi", () => {
  const result = filterLocations(LOCATIONS, "   ");
  assert.deepEqual(result, LOCATIONS);
  assert.notStrictEqual(result, LOCATIONS);
});

test("filtra per nome, città e indirizzo ignorando maiuscole e accenti", () => {
  assert.deepEqual(filterLocations(LOCATIONS, "PRATI").map(({ name }) => name), ["Prati"]);
  assert.deepEqual(filterLocations(LOCATIONS, "Roma").map(({ name }) => name), ["Piazza Bologna", "Prati", "Ponte Milvio"]);
  assert.deepEqual(filterLocations(LOCATIONS, "michéle").map(({ name }) => name), ["Piazza Bologna"]);
});

test("ricerca senza corrispondenze restituisce un elenco vuoto", () => {
  assert.deepEqual(filterLocations(LOCATIONS, "Cagliari"), []);
});
