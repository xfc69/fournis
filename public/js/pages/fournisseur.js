async function loadProfile() {
  const { response, data } = await window.AppApi.json("/api/me", { headers: window.AppSession.authHeaders() });
  if (!response.ok || data.role !== "fournisseur" || !data.fournisseur) {
    window.location.href = "/login.html";
    return;
  }

  document.getElementById("name").value = data.fournisseur.name || "";
  document.getElementById("category").value = data.fournisseur.category || "";
  document.getElementById("city").value = data.fournisseur.city || "";
  document.getElementById("phone").value = data.fournisseur.phone || "";
  document.getElementById("lat").value = data.fournisseur.lat || "";
  document.getElementById("lng").value = data.fournisseur.lng || "";
  document.getElementById("description").value = data.fournisseur.description || "";
}

document.getElementById("profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.getElementById("message");
  const errorEl = document.getElementById("error");
  message.hidden = true;
  errorEl.hidden = true;
  message.textContent = "";
  errorEl.textContent = "";

  const payload = {
    name: document.getElementById("name").value,
    category: document.getElementById("category").value,
    city: document.getElementById("city").value,
    phone: document.getElementById("phone").value,
    lat: Number(document.getElementById("lat").value) || null,
    lng: Number(document.getElementById("lng").value) || null,
    description: document.getElementById("description").value,
  };
  const { response, data } = await window.AppApi.json("/api/fournisseur/profile", {
    method: "PUT",
    headers: window.AppSession.authHeaders(),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    errorEl.textContent = data.error || "Unable to update profile.";
    errorEl.hidden = false;
    return;
  }
  message.textContent = "Profile updated.";
  message.hidden = false;
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await window.AppApi.json("/api/auth/logout", { method: "POST", headers: window.AppSession.authHeaders() });
  window.AppSession.clear();
  window.location.href = "/login.html";
});

loadProfile();
