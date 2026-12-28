(() => {
  "use strict";

  const loginForm = document.getElementById("loginForm");
  const demoActions = document.getElementById("demoActions");
  const registerForm = document.getElementById("registerForm");
  const forgotForm = document.getElementById("forgotForm");
  const resetForm = document.getElementById("resetForm");
  const forgotPasswordButton = document.getElementById("forgotPasswordButton");
  const resendOtpButton = document.getElementById("resendOtpButton");
  const loginTab = document.getElementById("loginTab");
  const registerTab = document.getElementById("registerTab");
  const message = document.getElementById("authMessage");
  const title = document.getElementById("formTitle");
  const description = document.getElementById("formDescription");
  const switcher = document.querySelector(".switcher");
  let resetEmail = "";
  let resendTimer = null;

  document.getElementById("year").textContent = String(new Date().getFullYear());

  function showMessage(text, success) {
    message.textContent = text;
    message.classList.toggle("success", Boolean(success));
    message.hidden = false;
  }

  function setMode(mode) {
    const registering = mode === "register";
    const forgot = mode === "forgot";
    const reset = mode === "reset";
    loginForm.hidden = registering || forgot || reset;
    demoActions.hidden = registering || forgot || reset;
    registerForm.hidden = !registering;
    forgotForm.hidden = !forgot;
    resetForm.hidden = !reset;
    switcher.hidden = forgot || reset;
    loginTab.classList.toggle("selected", !registering);
    registerTab.classList.toggle("selected", registering);
    loginTab.setAttribute("aria-selected", String(!registering));
    registerTab.setAttribute("aria-selected", String(registering));
    title.textContent = registering ? "Set up your business" : forgot ? "Forgot your password?" : reset ? "Reset your password" : "Sign in to your business";
    description.textContent = registering
      ? "Create your private workspace in just a few details."
      : forgot ? "We’ll email you a verification code."
        : reset ? "Verify the code and choose a strong new password."
          : "Pick up right where your business left off.";
    message.hidden = true;
  }

  function setLoading(form, loading) {
    form.querySelectorAll('button[type="submit"]').forEach((button) => { button.disabled = loading; });
  }

  forgotPasswordButton.addEventListener("click", () => setMode("forgot"));
  document.querySelectorAll("[data-back-login]").forEach((button) => {
    button.addEventListener("click", () => setMode("login"));
  });

  forgotForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = String(new FormData(forgotForm).get("email") || "").trim().toLowerCase();
    if (!email) return;
    setLoading(forgotForm, true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request a verification code.");
      resetEmail = email;
      document.getElementById("resetEmail").textContent = email;
      setMode("reset");
      showMessage(result.message, true);
      startResendCooldown();
    } catch (error) {
      showMessage(error.message || "Unable to request a verification code.");
    } finally {
      setLoading(forgotForm, false);
    }
  });

  function startResendCooldown() {
    clearInterval(resendTimer);
    let seconds = 60;
    resendOtpButton.disabled = true;
    resendOtpButton.textContent = `Resend OTP (${seconds}s)`;
    resendTimer = setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        clearInterval(resendTimer);
        resendOtpButton.disabled = false;
        resendOtpButton.textContent = "Resend OTP";
      } else {
        resendOtpButton.textContent = `Resend OTP (${seconds}s)`;
      }
    }, 1000);
  }

  resendOtpButton.addEventListener("click", async () => {
    resendOtpButton.disabled = true;
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: resetEmail })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not resend the code.");
      showMessage(result.message, true);
      startResendCooldown();
    } catch (error) {
      resendOtpButton.disabled = false;
      showMessage(error.message || "Could not resend the code.");
    }
  });

  resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(resetForm).entries());
    if (body.newPassword !== body.confirmPassword) {
      showMessage("New password and confirmation do not match.");
      return;
    }
    setLoading(resetForm, true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: resetEmail, otp: body.otp, newPassword: body.newPassword })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not reset the password.");
      resetForm.reset();
      setMode("login");
      showMessage(result.message, true);
    } catch (error) {
      showMessage(error.message || "Could not reset the password.");
    } finally {
      setLoading(resetForm, false);
    }
  });

  document.querySelectorAll("[data-toggle-password]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.togglePassword);
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      button.textContent = showing ? "Show" : "Hide";
    });
  });

  const passwordInput = document.getElementById("newPassword");
  passwordInput.addEventListener("input", () => {
    const value = passwordInput.value;
    const rules = {
      length: value.length >= 8,
      uppercase: /[A-Z]/.test(value),
      lowercase: /[a-z]/.test(value),
      numberSpecial: /[\d\W]/.test(value)
    };
    document.querySelectorAll("#strengthChecklist [data-rule]").forEach((item) => {
      item.classList.toggle("met", Boolean(rules[item.dataset.rule]));
    });
    const count = Object.values(rules).filter(Boolean).length;
    const bar = document.getElementById("strengthBar");
    bar.style.width = `${count * 25}%`;
    bar.dataset.strength = count < 2 ? "weak" : count < 4 ? "medium" : "strong";
  });

  async function submitForm(form, endpoint) {
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(form).entries());
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not complete the request.");
      window.location.assign(result.user && result.user.role === "superadmin" ? "/superadmin.html" : "/workspace.html");
    } catch (error) {
      showMessage(error.message || "Unable to reach eParchi. Check your connection and try again.");
    } finally {
      submit.disabled = false;
    }
  }

  loginTab.addEventListener("click", () => setMode("login"));
  registerTab.addEventListener("click", () => setMode("register"));
  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(loginForm, "/api/auth/login");
  });
  function createDemoBranding() {
    const stamp = document.createElement("canvas");
    stamp.width = 400;
    stamp.height = 400;
    const stampContext = stamp.getContext("2d");
    stampContext.strokeStyle = "#174f4d";
    stampContext.fillStyle = "#174f4d";
    stampContext.textAlign = "center";
    stampContext.textBaseline = "middle";
    stampContext.lineWidth = 9;
    stampContext.beginPath();
    stampContext.arc(200, 200, 178, 0, Math.PI * 2);
    stampContext.stroke();
    stampContext.lineWidth = 2;
    stampContext.beginPath();
    stampContext.arc(200, 200, 157, 0, Math.PI * 2);
    stampContext.stroke();
    stampContext.font = "700 23px Arial";
    stampContext.fillText("DEMO SAMPLE", 200, 132, 275);
    stampContext.font = "700 28px Arial";
    stampContext.fillText("MOBILE SHOP", 200, 200, 275);
    stampContext.font = "600 21px Arial";
    stampContext.fillText("PUNE", 200, 258, 240);

    const signature = document.createElement("canvas");
    signature.width = 640;
    signature.height = 180;
    const signatureContext = signature.getContext("2d");
    signatureContext.strokeStyle = "#233e43";
    signatureContext.fillStyle = "#233e43";
    signatureContext.lineWidth = 5;
    signatureContext.lineCap = "round";
    signatureContext.lineJoin = "round";
    signatureContext.beginPath();
    signatureContext.moveTo(42, 105);
    signatureContext.bezierCurveTo(87, 28, 91, 145, 132, 91);
    signatureContext.bezierCurveTo(171, 37, 162, 143, 207, 97);
    signatureContext.bezierCurveTo(247, 57, 259, 126, 300, 91);
    signatureContext.stroke();
    signatureContext.font = "italic 34px cursive";
    signatureContext.fillText("Demo Signature", 325, 105);
    signatureContext.font = "700 14px Arial";
    signatureContext.fillText("SAMPLE ONLY", 320, 146);

    return {
      stampUrl: stamp.toDataURL("image/png"),
      signatureUrl: signature.toDataURL("image/png")
    };
  }

  async function openDemo(button) {
    button.disabled = true;
    const otherButtons = Array.from(demoActions.querySelectorAll("button"));
    otherButtons.forEach((item) => { item.disabled = true; });
    try {
      const response = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ role: button.dataset.demoRole, branding: createDemoBranding() })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not open the demo workspace.");
      window.location.assign("/workspace.html");
    } catch (error) {
      showMessage(error.message || "Unable to reach the demo workspace. Check your connection and try again.");
    } finally {
      otherButtons.forEach((item) => { item.disabled = false; });
    }
  }

  demoActions.querySelectorAll("[data-demo-role]").forEach((button) => {
    button.addEventListener("click", () => openDemo(button));
  });
  registerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(registerForm, "/api/auth/register-tenant");
  });

  fetch("/api/auth/me", { credentials: "same-origin" })
    .then((response) => {
      if (!response.ok) return;
      response.json().then((result) => {
        window.location.replace(result.user && result.user.role === "superadmin" ? "/superadmin.html" : "/workspace.html");
      });
    })
    .catch(() => showMessage("The server could not be reached. You can try signing in again once it is available."));
})();
