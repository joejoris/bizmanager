
import { supabase } from "./supabaseClient.js";

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

const loginSection = document.getElementById("loginSection");
const registerSection = document.getElementById("registerSection");

const showRegisterButton =
    document.getElementById("showRegisterButton");

const showLoginButton =
    document.getElementById("showLoginButton");

const statusMessage = document.getElementById("status");

function showStatus(message, isError = false) {
    if (!statusMessage) return;

    statusMessage.textContent = message;
    statusMessage.style.color = isError ? "#dc2626" : "#15803d";
}

function showLogin() {
    loginSection?.classList.remove("hidden");
    registerSection?.classList.add("hidden");
    showStatus("");
}

function showRegister() {
    registerSection?.classList.remove("hidden");
    loginSection?.classList.add("hidden");
    showStatus("");
}

// Switch between login and registration
showRegisterButton?.addEventListener("click", showRegister);
showLoginButton?.addEventListener("click", showLogin);

// Check whether the user already has a session
async function checkSession() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
        console.error("Session error:", error.message);
        return;
    }

    if (data.session) {
     window.location.href = "./app.html";
    }
}

checkSession();

// REGISTER
registerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const fullName =
        document.getElementById("fullName").value.trim();

    const businessName =
        document.getElementById("businessName").value.trim();

    const businessType =
        document.getElementById("businessType").value;

    const email =
        document.getElementById("registerEmail").value.trim();

    const password =
        document.getElementById("registerPassword").value;

    if (!fullName || !businessName || !email || !password) {
        showStatus("Please complete all required fields.", true);
        return;
    }

    if (password.length < 8) {
        showStatus("Password must be at least 8 characters.", true);
        return;
    }

    const submitButton = registerForm.querySelector(
        'button[type="submit"]'
    );

    if (submitButton) submitButton.disabled = true;

    showStatus("Creating your account...");

    try {
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                emailRedirectTo: window.location.origin + "/auth.html",
                data: {
                    full_name: fullName,
                    business_name: businessName,
                    business_type: businessType || "Other"
                }
            }
        });

        if (error) throw error;

        if (data.session) {
            showStatus("Account created successfully!");
            window.location.href = "./app.html";
        } else {
            showStatus(
                "Account created. Please check your email and confirm your account before logging in."
            );
        }

    } catch (error) {
        console.error("Registration error:", error);
        showStatus(error.message || "Could not create account.", true);

    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});

// LOGIN
loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email =
        document.getElementById("loginIdentifier").value.trim();

    const password =
        document.getElementById("loginPassword").value;

    if (!email || !password) {
        showStatus("Enter your email and password.", true);
        return;
    }

    if (!email.includes("@")) {
        showStatus("Please log in using your registered email address.", true);
        return;
    }

    const submitButton = loginForm.querySelector(
        'button[type="submit"]'
    );

    if (submitButton) submitButton.disabled = true;

    showStatus("Logging in...");

    try {
        const { data, error } =
            await supabase.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        if (data.session) {
            showStatus("Login successful!");
            window.location.replace("index.html");
        }

    } catch (error) {
        console.error("Login error:", error);

        if (error.message?.toLowerCase().includes("email not confirmed")) {
            showStatus(
                "Your email is not confirmed. Check your inbox for the confirmation link.",
                true
            );
        } else {
            showStatus(
                error.message || "Login failed. Check your email and password.",
                true
            );
        }

    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});
