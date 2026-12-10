import { filterLocations, LOCATIONS } from "./locations.mjs";

const searchInput = document.querySelector("#location-search");
const clearButton = document.querySelector("#clear-search");
const list = document.querySelector("#location-list");
const emptyState = document.querySelector("#empty-state");
const status = document.querySelector("#search-status");

function renderLocations(query = "") {
  const visibleLocations = filterLocations(LOCATIONS, query);
  list.replaceChildren();
  for (const location of visibleLocations) {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    const address = document.createElement("address");
    name.textContent = location.name;
    address.textContent = location.address;
    item.append(name, address);
    list.append(item);
  }
  emptyState.hidden = visibleLocations.length !== 0;
  status.textContent = visibleLocations.length + (visibleLocations.length === 1 ? " sede trovata" : " sedi trovate");
}

function updateQuery(query) {
  const url = new URL(window.location.href);
  if (query.trim()) url.searchParams.set("sede", query.trim());
  else url.searchParams.delete("sede");
  window.history.replaceState({}, "", url);
}

const initialQuery = new URL(window.location.href).searchParams.get("sede") ?? "";
searchInput.value = initialQuery;
renderLocations(initialQuery);

searchInput.addEventListener("input", (event) => {
  const query = event.currentTarget.value;
  renderLocations(query);
  updateQuery(query);
});

clearButton.addEventListener("click", () => {
  searchInput.value = "";
  renderLocations();
  updateQuery("");
  searchInput.focus();
});
