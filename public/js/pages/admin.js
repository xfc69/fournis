const loginError = document.getElementById("loginError");
const inviteMessage = document.getElementById("inviteMessage");

async function loginAdmin(email, password) {
  loginError.hidden = true;
  loginError.textContent = "";
  const { response, data } = await window.AppApi.json("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    loginError.textContent = data.error || "Login failed.";
    loginError.hidden = false;
    return false;
  }
  window.AppSession.setAuth(data.token, data.role);
  loginError.hidden = true;
  return true;
}

async function loadFournisseurs() {
  if (window.AppSession.getRole() !== "admin") return;
  const { response, data: rows } = await window.AppApi.json("/api/admin/fournisseurs", {
    headers: window.AppSession.authHeaders(),
  });
  if (!response.ok) return;
  const body = document.getElementById("adminRows");
  body.innerHTML = "";

  rows.forEach((f) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td contenteditable="true">${f.name || ""}</td>
      <td contenteditable="true">${f.category || ""}</td>
      <td contenteditable="true">${f.city || ""}</td>
      <td contenteditable="true">${f.phone || ""}</td>
      <td>
        <button data-save="${f.id}">Save</button>
        <button class="danger" data-delete="${f.id}">Delete</button>
      </td>
    `;
    body.appendChild(tr);
  });
}

document.getElementById("adminLoginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.getElementById("adminEmail").value;
  const password = document.getElementById("adminPassword").value;
  const ok = await loginAdmin(email, password);
  if (ok) loadFournisseurs();
});

document.getElementById("inviteForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.getElementById("inviteEmail").value;
  inviteMessage.hidden = true;
  inviteMessage.textContent = "";

  const { response, data } = await window.AppApi.json("/api/admin/invites", {
    method: "POST",
    headers: window.AppSession.authHeaders(),
    body: JSON.stringify({ email }),
  });
  if (!response.ok) {
    inviteMessage.className = "toast error";
    inviteMessage.textContent = data.error || "Failed to create invite.";
    inviteMessage.hidden = false;
    return;
  }

  const fullLink = `${window.location.origin}${data.inviteLink}`;
  inviteMessage.className = "toast success";
  inviteMessage.textContent = `Invite created: ${fullLink}`;
  inviteMessage.hidden = false;
});

document.getElementById("adminRows").addEventListener("click", async (event) => {
  const saveId = event.target.getAttribute("data-save");
  const deleteId = event.target.getAttribute("data-delete");
  if (!saveId && !deleteId) return;

  const row = event.target.closest("tr");
  if (saveId) {
    const cells = row.querySelectorAll("td");
    const payload = {
      name: cells[0].textContent.trim(),
      category: cells[1].textContent.trim(),
      city: cells[2].textContent.trim(),
      phone: cells[3].textContent.trim(),
      lat: null,
      lng: null,
      description: "",
    };
    await window.AppApi.json(`/api/admin/fournisseurs/${saveId}`, {
      method: "PUT",
      headers: window.AppSession.authHeaders(),
      body: JSON.stringify(payload),
    });
    loadFournisseurs();
  }

  if (deleteId) {
    await window.AppApi.json(`/api/admin/fournisseurs/${deleteId}`, {
      method: "DELETE",
      headers: window.AppSession.authHeaders(),
    });
    loadFournisseurs();
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await window.AppApi.json("/api/auth/logout", {
    method: "POST",
    headers: window.AppSession.authHeaders(),
  });
  window.AppSession.clear();
  window.location.href = "/login.html";
});

if (window.AppSession.getToken() && window.AppSession.getRole() === "admin") {
  loadFournisseurs();
}
