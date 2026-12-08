const API_BASE = window.CODEBLOOM_CONFIG.API_BASE;

document.addEventListener("DOMContentLoaded", async () => {

    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    const titleEl = document.getElementById("verification-title");
    const statusEl = document.getElementById("status-message");
    const successActions = document.getElementById("success-actions");
    const verificationActions =
    document.getElementById("verification-actions");

    const resendButton =
        document.getElementById("resend-verification-btn");

    const resendEmailInput =
        document.getElementById("resend-email");

    // Register resend button
    if (resendButton) {

        resendButton.addEventListener("click", async () => {

            const email = resendEmailInput.value.trim();

            if (!email) {
                alert("Please enter your email address.");
                return;
            }

            try {

                const response = await fetch(
                    `${API_BASE}/auth/resend-verification`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            email
                        })
                    }
                );

                const data = await response.json();

                if (response.ok) {

                    titleEl.textContent =
                        "📧 Verification Email Sent";

                    titleEl.style.color =
                        "#6bcf7f";

                    statusEl.textContent =
                        data.message ||
                        "A new verification email has been sent to your inbox.";

                    verificationActions.style.display =
                        "none";

                } else {

                    alert(
                        data.error ||
                        "Unable to resend verification email."
                    );
                }

            } catch (error) {

                console.error(error);

                alert(
                    "Unable to contact the server."
                );
            }

        });

    }

    // User just signed up
    if (!token) {

        verificationActions.style.display = "block";

        return;
    }

    // Token exists, begin verification
    titleEl.textContent = "⏳ Verifying Email...";
    titleEl.style.color = "#f6d88f";

    statusEl.textContent =
        "Please wait while we verify your email address.";

    try {

        const response = await fetch(
            `${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`
        );

        const data = await response.json();

        if (response.ok) {

            titleEl.textContent = "✅ Email Verified";
            titleEl.style.color = "#6bcf7f";

            statusEl.textContent =
                "Your email address has been successfully verified. Redirecting you to your dashboard...";

            successActions.style.display = "block";

            setTimeout(() => {
                window.location.href = "dashboard.html";
            }, 3000);

        } else {

            titleEl.textContent = "❌ Verification Failed";
            titleEl.style.color = "#ff6b6b";

            statusEl.textContent =
                data.error ||
                "This verification link is invalid or has expired.";

            verificationActions.style.display = "block";
        }

    } catch (error) {

        console.error(error);

        titleEl.textContent = "⚠️ Verification Error";
        titleEl.style.color = "#ffb84d";

        statusEl.textContent =
            "Unable to verify your email at this time. Please try again later.";

        verificationActions.style.display = "block";
    }

});