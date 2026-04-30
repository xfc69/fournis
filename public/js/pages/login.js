const form = document.getElementById("loginForm");
const message = document.getElementById("message");
const errorEl = document.getElementById("error");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.hidden = true;
  errorEl.hidden = true;
  message.textContent = "";
  errorEl.textContent = "";

  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;
  const { response, data } = await window.AppApi.json("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    errorEl.textContent = data.error || "Login failed.";
    errorEl.hidden = false;
    return;
  }

  window.AppSession.setAuth(data.token, data.role);
  message.textContent = "Login successful. Redirecting...";
  message.hidden = false;
  window.location.href = data.role === "admin" ? "/admin.html" : "/fournisseur.html";
});
