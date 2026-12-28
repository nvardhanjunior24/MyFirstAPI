// 1. Ambil elemen-elemen penting dari halaman HTML
const form = document.getElementById("login-form");
const identifierInput = document.getElementById("identifier");
const passwordInput = document.getElementById("password");
const toggleBtn = document.getElementById("toggle-password");
const statusEl = document.getElementById("form-status");
const submitBtn = document.getElementById("submit-btn");

// Tampilkan atau sembunyikan kata sandi
toggleBtn.addEventListener("click", function() {
    if (passwordInput.type === "password") {
        passwordInput.type = "text"
        toggleBtn.textContent = "sembunyi"
    } else {
        passwordInput.type = "password"
        toggleBtn.textContent = "lihat"
    }
})

// 3. Fungsi bantuan untuk menampilkan pesan status
function tampilkanStatus(pesan, tipe) {
    statusEl.textContent = pesan
    statusEl.className = "status-msg"

    if (tipe === "error") {
        statusEl.classList.add("error")
    } else if (tipe === "success") {
        statusEl.classList.add("success")
    }
}

// 4. Fungsi bantuan untuk mengunci/membuka form saat proses kirim
function aturLoading(sedangProses) {
    submitBtn.disabled = sedangProses
    identifierInput.disabled = sedangProses
    passwordInput.disabled = sedangProses

    if (sedangProses) {
        submitBtn.textContent = "Memproses..."
    } else {
        submitBtn.textContent = "Masuk"
    }
}

// 5. Saat form disubmit
form.addEventListener("submit", async function(event) {
    // Cegah halaman reload otomatis
    event.preventDefault()

    // Ambil nilai input dan buang spasi di awal/akhir identifier
    const identifier = identifierInput.value.trim()
    const password = passwordInput.value

    // Cek apakah ada kolom yang masih kosong
    if (identifier === "" || password === "") {
        tampilkanStatus("Lengkapi username/email/no. HP dan kata sandi.", "error")
        return
    }

    // Siapkan data yang akan dikirim ke server
    const dataKirim = {
        identifier: identifier,
        password: password
    }

    aturLoading(true)
    tampilkanStatus("", "")

    try {
        const response = await fetch("/api/login", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(dataKirim)
        })

        const data = await response.json().catch( () => ({})) 

        if (!response.ok) {
            tampilkanStatus(data.message || "Periksa kembali data masuk Anda.", "error");
            aturLoading(false);
            return;
        }

        // Simpan data user sementara untuk ditampilkan di user.html
        if (data.user) {
            sessionStorage.setItem("myfirstapi_user", JSON.stringify(data.user))
        }

        tampilkanStatus("Berhasil masuk. Mengalihkan...", "success");

        setTimeout(() => {
            const tujuan = data.user && data.user.role === "admin" ? "admin.html": "user.html"
            window.location.href = tujuan
        }, 800);
    } catch(error) {
        console.error("Detail error login:", error);
        tampilkanStatus("Server belum terhubung. Coba lagi nanti.", "error");
        aturLoading(false)
    }
})