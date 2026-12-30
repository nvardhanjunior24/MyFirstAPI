const logoutBtn = document.getElementById("logout-btn")
const sessionInfo = document.getElementById("session-info")
const adminStatus = document.getElementById("admin-status")
const usersList = document.getElementById("users-list")
const refreshUsersBtn = document.getElementById("refresh-users-btn")
const adminActionStatus = document.getElementById("admin-action-status")

async function periksaSesiAdmin() {
    try {
        const response = await fetch("/api/me", {
            credentials: "include"
        })

        if (cekError401(response)) {
            return
        }

        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
            sessionInfo.textContent = data.message || "Gagal memeriksa sesi."
            return
        }

        currentUser = data.user

        if (currentUser.role !== "admin") {
            window.location.replace("user.html")
            return
        }

        const label = currentUser.username || currentUser.email || "Admin"
        sessionInfo.textContent = `Masuk sebagai ${label} (${currentUser.role})`
        await loadUsers()
    } catch (err) {
        console.error("Gagal memeriksa sesi admin:", err)
        sessionInfo.textContent = "Tidak dapat terhubung ke server."
    }
}

function setActionStatus (message, type="") {
    adminActionStatus.textContent = message
    adminActionStatus.className = type ? `status-msg ${type}` : "status-msg"
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
}

async function handleAdminMutation(url, method, payload, successFallback) {
    setActionStatus("Memproses perubahan...", "")

    try {
        const options = {
            method, credentials: "include"
        }

        if (payload !== undefined) {
            options.headers = {"Content-Type": "application/json"}
            options.body = JSON.stringify(payload)
        }

        const response = await fetch(url, options)
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
            setActionStatus(data.message || "Aksi admin gagal.", "error")
            if (cekError401(response)) {
                return
            }
            return
        }

        if (data.selfDelete || data.selfRevoke) {
            sessionStorage.removeItem("myfirstapi_user")
            sessionStorage.removeItem("myfirstapi_role")
            window.location.href = "index.html"
            return
        }

        if (data.selfDemoted) {
            if (currentUser) {
                currentUser.role ="user"
                sessionStorage.setItem("myfirstapi_user", JSON.stringify(currentUser))
            }
            sessionStorage.setItem("myfirstapi_role", "user")
            window.location.href = "user.html"
            return
        }

        setActionStatus(data.message || successFallback, "success")
        await loadUsers()
    } catch (err) {
        console.error("Gagal menjalankan aksi admin:", err)
        setActionStatus("Tidak dapat terhubung ke server.", "error")
    }
}

function renderUsers(users) {
    usersList.innerHTML = users.map(function (u) {
        const isSelf = currentUser && Number(u.id) === Number(currentUser.id)
        const isOtherAdmin = u.role === "admin" && !isSelf
        const disabledAttr = isOtherAdmin ? "disabled" : ""
        const selfNote = isSelf ? " <em>(akun aktif)</em>" : ""
        const adminNote = isOtherAdmin ? " <em>(akun admin)</em>" : ""
        const lockedNote = isOtherAdmin
            ? `<div style="color: var(--error); font-size: 0.8rem; margin-top: 4px;">Akun admin lain tidak dapat diubah.</div>`
            : ""

        return `
            <tr data-user-id="${u.id}" data-role="${escapeHtml(u.role)}" data-self="${isSelf}">
                <td>#${u.id}</td>
                <td><strong>${escapeHtml(u.username)}</strong><br>${escapeHtml(u.email)}${selfNote}${adminNote}${lockedNote}</td>
                <td>${escapeHtml(u.phone || "-")}</td>
                <td>
                    <select data-action="role" ${disabledAttr}>
                        <option value="user" ${u.role === "user" ? "selected" : ""}>user</option>
                        <option value="admin" ${u.role === "admin" ? "selected" : ""}>admin</option>
                    </select>
                    <button type="button" class="logout-btn" data-action="save-role" ${disabledAttr}>Simpan Role</button>
                </td>
                <td>
                    <select data-action="status" ${disabledAttr}>
                        <option value="active" ${u.status === "active" ? "selected" : ""}>active</option>
                        <option value="inactive" ${u.status === "inactive" ? "selected" : ""}>inactive</option>
                    </select>
                    <button type="button" class="logout-btn" data-action="save-status" ${disabledAttr}>Simpan Status</button>
                </td>
                <td>
                    <button type="button" class="logout-btn" data-action="delete" ${disabledAttr}>Hapus</button>
                </td>
            </tr>
        `
    }).join("")
}

async function loadUsers () {
    if (!currentUser || currentUser.role !== "admin") {
        adminStatus.textContent = "Silakan login sebagai admin terlebih dahulu."
        adminStatus.className = "status-msg error" 
        return
    }
    
    adminStatus.textContent = "Memuat daftar pengguna..."
    adminStatus.className = "status-msg"
    usersList.textContent = ""

    try {
        const response = await fetch("/api/admin/users", {credentials: "include"})
        const data = await response.json().catch(() => ({}))

        if (cekError401(response)) {
            return
        }

        if (!response.ok) {
            adminStatus.textContent = data.message || "Endpoint admin belum tersedia"
            adminStatus.classList.add("error")
            return
        }

        const users = Array.isArray(data.users) ? data.users : []
        adminStatus.textContent = `Total akun: ${users.length}`
        adminStatus.classList.add("success")

        renderUsers(users)
    } catch (err) {
        console.error("Gagal memuat pengguna:", err)
        adminStatus.textContent = "Tidak dapat terhubung ke server."
        adminStatus.classList.add("error")
    }
}

usersList.addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-action]")
    if (!btn) {
        return
    }
    const container = btn.closest("[data-user-id]")
    if (!container) {
        return
    }

    const isSelf = container.dataset.self === "true"
    if (isSelf && !window.confirm("Apakah yakin mengubah akun admin ini?")) {
        return
    }

    const action = btn.dataset.action
    const userId = container.dataset.userId

    if (action === "save-status") {
        const select = container.querySelector('select[data-action="status"]')
        await handleAdminMutation(
            `/api/admin/users/${userId}/status`,
            "PATCH",
            {status: select.value},
            "Status pengguna berhasil diperbarui."
        )
    } else if (action === "save-role") {
        const select = container.querySelector('select[data-action="role"]')
        await handleAdminMutation(
            `/api/admin/users/${userId}/role`,
            "PATCH",
            {role: select.value},
            "Role pengguna berhasil diperbarui."
        )
    } else if (action === "delete") {
        const confirmed = window.confirm(`Hapus akun #${userId}? Tindakan ini tidak bisa dibatalkan.`)
        if (!confirmed) {
            return
        }
        await handleAdminMutation(
            `/api/admin/users/${userId}`,
            "DELETE",
            undefined,
            "Pengguna berhasil dihapus."
        )
    }
})

refreshUsersBtn.addEventListener("click", loadUsers)

logoutBtn.addEventListener("click", async function () {
    try {
        await fetch("/api/logout", {
            method: "POST",
            credentials: "include"
        })
    } catch (err) {
        console.error("Gagal logout di server:", err)
    } finally {
        sessionStorage.removeItem("myfirstapi_user")
        sessionStorage.removeItem("myfirstapi_role")
        window.location.href = "index.html"
    }
})

periksaSesiAdmin()