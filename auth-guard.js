
import { supabase } from "./supabaseClient.js";

async function protectDashboard() {
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session) {
        window.location.replace("auth.html");
        return;
    }

    const { data: business, error: businessError } =
        await supabase
            .from("businesses")
            .select("business_name")
            .maybeSingle();

    if (businessError) {
        console.error(businessError);
    }

    const nameElement = document.querySelector(".user-info span");

    if (nameElement) {
        nameElement.textContent =
            business?.business_name || "My Business";
    }

    document.body.classList.remove("auth-checking");
}

protectDashboard();

document.getElementById("logoutButton")
    ?.addEventListener("click", async () => {
        const { error } = await supabase.auth.signOut();

        if (error) {
            alert("Could not log out. Please try again.");
            return;
        }

        window.location.replace("auth.html");
    });
