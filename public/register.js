const form = document.getElementById("register-form");
const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const phoneInput = document.getElementById("phone");
const passwordInput = document.getElementById("password");
const togglePasswordBtn = document.getElementById("toggle-password");
const statusEl = document.getElementById("form-status");
const submitBtn = document.getElementById("submit-btn");

function setStatus(message, state="") {
    statusEl.textContent = message
    state ? statusEl.dataset.state = state : statusEl.removeAttribute("data-state")

}

togglePasswordBtn.addEventListener("click", () => {
    const isHidden = passwordInput.type === "password"
    passwordInput.type = isHidden ? "text" : "password"
    togglePasswordBtn.textContent = isHidden ? "sembunyi" : "lihat"
})

form.addEventListener("submit", async(event) => {
    event.preventDefault()

    const username = usernameInput.value.trim()
    const email = emailInput.value.trim();
    const phone = phoneInput.value.trim();
    const password = passwordInput.value

    // 1. Cek wajib isi
    if (!username || !email || !password) {
        setStatus("Username, email, dan kata sandi wajib diisi.", "error") 
        return
    }

    // 2. Cek format email dasar
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailPattern.test(email)) {
        setStatus("Format email tidak valid.", "error")
        emailInput.focus()
        return
    }

    // 3. Cek panjang minimal kata sandi
    if(password.length < 8) {
        setStatus("Kata sandi minimal 8 karakter.", "error")
        passwordInput.focus()
        return
    }

    submitBtn.disabled = true
    setStatus("Memproses pendaftaran...", "")

    try {
        const response = await fetch("/api/register", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({username, email, phone, password})
        })

        const data = await response.json().catch( () => ({}))

        if (!response.ok) {
            setStatus(data.message || "Pendaftaran gagal.", "error")
            submitBtn.disabled = false
            return
        }

        setStatus(data.message || "Akun berhasil dibuat. Mengalihkan ke halaman masuk...", "success")
        form.reset()
        passwordInput.type = "password"
        togglePasswordBtn.textContent = "lihat"

        setTimeout(() => {
            window.location.href = "index.html"
        }, 1200)
    } catch (err) {
        console.error("Gagal daftar: ", err)
        setStatus("Tidak dapat terhubung ke server.", "error")
        submitBtn.disabled = false
    }
})