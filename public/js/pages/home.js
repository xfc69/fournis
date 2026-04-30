const DEBOUNCE_MS = 320;

const map = L.map("map", {
  zoomControl: true,
  scrollWheelZoom: true,
}).setView([36.8065, 10.1815], 7);

let markers = [];
let debounceTimer = null;
let suppressNextDebounced = false;

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
}).addTo(map);

function escapeHtml(unsafe) {
  if (unsafe == null || unsafe === "") return "";
  const div = document.createElement("div");
  div.textContent = unsafe;
  return div.innerHTML;
}

function buildQueryParams() {
  const q = document.getElementById("searchInput").value.trim();
  const category = document.getElementById("category").value;
  const city = document.getElementById("city").value;
  const sort = document.getElementById("sort").value;
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (city) params.set("city", city);
  if (sort && sort !== "name") params.set("sort", sort);
  return params;
}

function updateSelectOptions(selectId, values, allLabel) {
  const select = document.getElementById(selectId);
  const previousValue = select.value;
  select.innerHTML = "";

  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = allLabel;
  select.appendChild(allOption);

  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = selectId === "category" ? formatCategory(value) : value;
    select.appendChild(option);
  });

  if ([...select.options].some((option) => option.value === previousValue)) {
    select.value = previousValue;
  }
}

async function loadFilterOptions() {
  try {
    const response = await fetch("/api/fournisseurs/meta");
    if (!response.ok) return;
    const data = await response.json();
    updateSelectOptions("category", data.categories || [], "All categories");
    updateSelectOptions("city", data.cities || [], "All cities");
  } catch (_err) {
    // Keep dropdown defaults if metadata cannot be loaded.
  }
}

function clearMarkers() {
  markers.forEach((marker) => map.removeLayer(marker));
  markers = [];
}

function fitToMarkers() {
  if (markers.length === 0) return;
  if (markers.length === 1) {
    const m = markers[0];
    map.setView(m.getLatLng(), Math.max(map.getZoom(), 12));
    return;
  }
  map.fitBounds(L.featureGroup(markers).getBounds(), { padding: [28, 28], maxZoom: 13 });
}

async function runSearch(showLoading = true) {
  const loading = document.getElementById("resultsLoading");
  const meta = document.getElementById("resultMeta");
  const container = document.getElementById("results");

  if (showLoading) loading.hidden = false;

  try {
    const params = buildQueryParams();
    const qs = params.toString();
    const url = qs ? `/api/fournisseurs?${qs}` : "/api/fournisseurs";
    const response = await fetch(url);
    const fournisseurs = await response.json();

    container.innerHTML = "";
    clearMarkers();
    loading.hidden = true;

    const n = fournisseurs.length;
    if (n === 0) {
      meta.textContent = "No suppliers match these filters.";
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "Try a different keyword, clear the search box, or widen category / city filters.";
      container.appendChild(empty);
      return;
    }

    meta.textContent = `${n} supplier${n === 1 ? "" : "s"} found.`;

    fournisseurs.forEach((f) => {
      const card = document.createElement("article");
      card.className = "card";
      card.setAttribute("role", "listitem");

      const title = document.createElement("h3");
      title.textContent = f.name || "Unnamed";
      card.appendChild(title);

      const tags = document.createElement("div");
      tags.className = "card-tags";
      const catSpan = document.createElement("span");
      catSpan.className = "pill";
      catSpan.textContent = f.category ? formatCategory(f.category) : "Uncategorized";
      const citySpan = document.createElement("span");
      citySpan.className = "pill pill-muted";
      citySpan.textContent = f.city || "Location TBD";
      tags.append(catSpan, citySpan);
      card.appendChild(tags);

      if (f.description) {
        const desc = document.createElement("p");
        desc.className = "card-desc";
        desc.textContent = f.description;
        card.appendChild(desc);
      }

      const actions = document.createElement("div");
      actions.className = "card-actions";
      if (f.phone) {
        const tel = document.createElement("a");
        tel.href = `tel:${f.phone}`;
        tel.className = "link-action";
        tel.textContent = "Call";
        actions.appendChild(tel);

        const wa = document.createElement("a");
        wa.href = `https://wa.me/${String(f.phone).replace(/\D/g, "")}`;
        wa.target = "_blank";
        wa.rel = "noreferrer noopener";
        wa.className = "link-action link-action-accent";
        wa.textContent = "WhatsApp";
        actions.appendChild(wa);
      } else {
        const note = document.createElement("span");
        note.className = "muted small";
        note.textContent = "No phone on file";
        actions.appendChild(note);
      }
      card.appendChild(actions);
      container.appendChild(card);

      if (f.lat != null && f.lng != null && !Number.isNaN(Number(f.lat)) && !Number.isNaN(Number(f.lng))) {
        const marker = L.marker([Number(f.lat), Number(f.lng)]).addTo(map);
        const popupParts = [];
        popupParts.push(`<strong>${escapeHtml(f.name)}</strong>`);
        if (f.city) popupParts.push(escapeHtml(f.city));
        if (f.category) popupParts.push(escapeHtml(formatCategory(f.category)));
        marker.bindPopup(popupParts.join("<br>"));
        marker.on("click", () => {
          card.scrollIntoView({ behavior: "smooth", block: "nearest" });
          highlightCard(card);
        });
        markers.push(marker);
      }
    });

    fitToMarkers();
  } catch (_err) {
    loading.hidden = true;
    meta.textContent = "Could not load results.";
    const errEl = document.createElement("p");
    errEl.className = "error";
    errEl.textContent = "Something went wrong. Check your connection and try again.";
    container.innerHTML = "";
    container.appendChild(errEl);
  }
}

function formatCategory(value) {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function highlightCard(card) {
  document.querySelectorAll(".card.is-focused").forEach((c) => c.classList.remove("is-focused"));
  card.classList.add("is-focused");
}

function scheduleSearch() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    runSearch(true);
  }, DEBOUNCE_MS);
}

document.getElementById("searchInput").addEventListener("input", () => {
  const clearBtn = document.getElementById("clearSearch");
  clearBtn.hidden = document.getElementById("searchInput").value.trim() === "";
  if (!suppressNextDebounced) scheduleSearch();
  suppressNextDebounced = false;
});

document.getElementById("clearSearch").addEventListener("click", () => {
  suppressNextDebounced = true;
  document.getElementById("searchInput").value = "";
  document.getElementById("clearSearch").hidden = true;
  runSearch(true);
});

["category", "city", "sort"].forEach((id) => {
  document.getElementById(id).addEventListener("change", () => runSearch(true));
});

document.getElementById("resetFilters").addEventListener("click", () => {
  suppressNextDebounced = true;
  document.getElementById("searchInput").value = "";
  document.getElementById("clearSearch").hidden = true;
  document.getElementById("category").value = "";
  document.getElementById("city").value = "";
  document.getElementById("sort").value = "name";
  runSearch(true);
});

document.getElementById("recenterBtn").addEventListener("click", () => fitToMarkers());

(async () => {
  await loadFilterOptions();
  runSearch(true);
})();
