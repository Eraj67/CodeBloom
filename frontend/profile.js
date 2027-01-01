const API_BASE = window.CODEBLOOM_CONFIG.API_BASE;

document.addEventListener("DOMContentLoaded", async () => {
  const isLoggedIn = await auth.init();
  if (!isLoggedIn) {
    window.location.href = "auth/auth.html";
    return;
  }

  await loadProfile();
  await loadStats();
  setupEventListeners();
});

async function loadProfile() {
  try {
    const response = await fetch(`${API_BASE}/profile/me`, {
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error("Failed to load profile");
    }

    const data = await response.json();
    const profile = data.profile;

    document.getElementById("profile-name").textContent =
      profile.displayName || auth.user.email.split("@")[0];
    document.getElementById("profile-email").textContent = auth.user.email;

    if (profile.bio) {
      document.getElementById("profile-bio").textContent = profile.bio;
    }

    if (profile.avatarUrl) {
      document.getElementById("avatar-preview").src = profile.avatarUrl;
      document.getElementById("avatar-preview").style.display = "block";
      document.getElementById("avatar-placeholder").style.display = "none";
    } else {
      document.getElementById("avatar-preview").style.display = "none";
      document.getElementById("avatar-placeholder").style.display = "flex";
    }

    document.getElementById("edit-name").value = profile.displayName || "";
    document.getElementById("edit-bio").value = profile.bio || "";
  } catch (error) {
    console.error("Error loading profile:", error);
    alert("Failed to load profile");
  }
}

async function loadStats() {
  try {
    const response = await fetch(`${API_BASE}/profile/stats`, {
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error("Failed to load stats");
    }

    const data = await response.json();
    const stats = data.stats;

    document.getElementById("stat-lessons").textContent = stats.totalCompletedLessons;
    document.getElementById("stat-challenges").textContent = stats.totalCompletedChallenges;

    const joinDate = new Date(stats.memberSince);
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    document.getElementById("stat-joined").textContent =
      `${monthNames[joinDate.getMonth()]} ${joinDate.getFullYear()}`;

    document.getElementById("profile-member-since").textContent =
      `Member since ${monthNames[joinDate.getMonth()]} ${joinDate.getFullYear()}`;
  } catch (error) {
    console.error("Error loading stats:", error);
  }
}

function setupEventListeners() {
  const btnToggleEdit = document.getElementById("btn-toggle-edit");
  const editForm = document.getElementById("edit-form");
  const btnCancelEdit = document.getElementById("btn-cancel-edit");
  const profileForm = document.getElementById("profile-form");

  btnToggleEdit.addEventListener("click", () => {
    editForm.style.display = editForm.style.display === "none" ? "block" : "none";
    btnToggleEdit.style.display = "none";
  });

  btnCancelEdit.addEventListener("click", () => {
    editForm.style.display = "none";
    btnToggleEdit.style.display = "block";
  });

  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    await updateProfile();
  });

  const avatarInput = document.getElementById("edit-avatar");
  avatarInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        document.getElementById("avatar-preview").src = event.target.result;
        document.getElementById("avatar-preview").style.display = "block";
        document.getElementById("avatar-placeholder").style.display = "none";
      };
      reader.readAsDataURL(file);
    }
  });

  const btnTogglePassword = document.getElementById("btn-toggle-password");
  const passwordForm = document.getElementById("password-form");
  const btnCancelPassword = document.getElementById("btn-cancel-password");
  const changePasswordForm = document.getElementById("change-password-form");

  btnTogglePassword.addEventListener("click", () => {
    passwordForm.style.display = passwordForm.style.display === "none" ? "block" : "none";
  });

  btnCancelPassword.addEventListener("click", () => {
    passwordForm.style.display = "none";
    changePasswordForm.reset();
  });

  changePasswordForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    await changePassword();
  });
}

async function updateProfile() {
  const displayName = document.getElementById("edit-name").value.trim();
  const bio = document.getElementById("edit-bio").value.trim();
  const avatarFile = document.getElementById("edit-avatar").files[0];

  try {
    if (displayName || bio) {
      const response = await fetch(`${API_BASE}/profile/me`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          displayName: displayName || null,
          bio: bio || null,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to update profile");
      }
    }

    if (avatarFile) {
      const formData = new FormData();
      formData.append("avatar", avatarFile);

      const response = await fetch(`${API_BASE}/profile/avatar`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to upload avatar");
      }
    }

    alert("Profile updated successfully!");
    document.getElementById("edit-form").style.display = "none";
    document.getElementById("btn-toggle-edit").style.display = "block";
    await loadProfile();
  } catch (error) {
    console.error("Error updating profile:", error);
    alert("Failed to update profile");
  }
}

async function changePassword() {
  const currentPassword = document.getElementById("current-password").value;
  const newPassword = document.getElementById("new-password").value;
  const confirmPassword = document.getElementById("confirm-password").value;

  if (newPassword !== confirmPassword) {
    alert("New passwords do not match");
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/auth/password`, {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        currentPassword,
        newPassword,
      }),
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "Failed to change password");
    }

    alert("Password changed successfully!");
    document.getElementById("password-form").style.display = "none";
    document.getElementById("change-password-form").reset();
  } catch (error) {
    console.error("Error changing password:", error);
    alert(error.message || "Failed to change password");
  }
}


// ==========================================
// CERTIFICATE LIBRARY
// ==========================================

// Load certificates from the backend
async function loadCertificates() {
    try {
        const response = await fetch(`${API_BASE}/profile/certificates`, {
            credentials: "include",
        });

        if (!response.ok) {
            throw new Error("Failed to load certificates");
        }

        const certificates = await response.json();

        displayCertificates(certificates);

    } catch (error) {
        console.error("Error loading certificates:", error);

        const container = document.getElementById("certificate-list");

        if (container) {
            container.textContent =
                "Unable to load certificates. Please try again.";
        }
    }
}


// Create a safe certificate link
function createSafeLink(url, text, download = false) {
    if (typeof url !== "string" || !url.trim()) {
        return null;
    }

    try {
        const parsedUrl = new URL(url, window.location.origin);

        // Allow only HTTP and HTTPS protocols
        if (!["https:", "http:"].includes(parsedUrl.protocol)) {
            return null;
        }

        // Restrict links to approved application origins
        const allowedOrigins = [
            window.location.origin,
            new URL(API_BASE, window.location.origin).origin
        ];

        if (!allowedOrigins.includes(parsedUrl.origin)) {
            return null;
        }

        // Create link safely
        const link = document.createElement("a");
        link.href = parsedUrl.href;
        link.textContent = text;

        if (download) {
            link.download = "";
        } else {
            link.target = "_blank";
            link.rel = "noopener noreferrer";
        }

        return link;

    } catch (error) {
        console.error("Invalid certificate URL:", error);
        return null;
    }
}


// Display certificates on the profile
function displayCertificates(certificates) {
    const container = document.getElementById("certificate-list");

    if (!container) return;
    
    // Update certificate counter
    const counter = document.getElementById("certificate-count");
    const validCertificates = Array.isArray(certificates)
      ? certificates.filter(cert =>
        cert && typeof cert === "object" && !Array.isArray(cert)
        )
        :[];

    if (counter) {
        counter.textContent = `${validCertificates.length} ${
        validCertificates.length === 1 ? "Certificate" : "Certificates"
      }`;
    }

    // Show View All link only when there are more than six certificates
    const viewAllLink = document.getElementById("view-all-certificates");

    if (viewAllLink) {
        viewAllLink.hidden = validCertificates.length <= 6;
   }
    // Clear previous certificates
    container.replaceChildren();

    // Handle invalid or empty certificate data
    if (validCertificates.length === 0) {
        container.textContent = "No certificates yet.";
        return;
    }

    // Display a maximum of six certificates
    const visibleCertificates = validCertificates.slice(0, 6);

    visibleCertificates.forEach(cert => {

        // Create certificate card
        const card = document.createElement("div");
        card.className = "certificate-card";

        // Certificate title
        const title = document.createElement("h3");
        title.textContent = cert.courseName || "Untitled Certificate";

        // Certificate date
        const date = document.createElement("p");
        date.textContent =
            `Earned: ${cert.dateEarned || "Date unavailable"}`;

        // Add title and date to card
        card.append(title, date);

        // Create View link
        const viewLink = createSafeLink(cert.viewUrl, "View");

        // Create Download link
        const downloadLink = createSafeLink(
            cert.downloadUrl,
            "Download",
            true
        );

        // Add links only when URLs are valid
        if (viewLink) card.appendChild(viewLink);

        if (downloadLink) card.appendChild(downloadLink);

        // Add certificate card to container
        container.appendChild(card);
    });
}
