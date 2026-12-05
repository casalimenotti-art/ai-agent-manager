export const LOCATIONS = [
  { name: "Piazza Bologna", address: "Via Michele di Lando, 22-24, 00162 Roma RM, Italia" },
  { name: "Prati", address: "Via Vittoria Colonna, 19, 00193 Roma RM, Italia" },
  { name: "Ponte Milvio", address: "Via Flaminia, 485, 00191 Roma RM, Italia" },
  { name: "Latina", address: "Via Armando Diaz, 11, 04100 Latina LT, Italia" },
];

function normalize(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("it").trim();
}

export function filterLocations(locations, query) {
  const search = normalize(query);
  if (!search) return [...locations];
  return locations.filter(({ name, address }) => normalize(name + " " + address).includes(search));
}
