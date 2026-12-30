// Sebelum menjalankan Server jangan lupa install Folder paket bawaan npm,
// Bisa di-install dengan mengetik "npm install" di terminal

const path = require("path")
const express = require("express")
const bcrypt = require("bcryptjs")
const db = require("./db")
const crypto = require("crypto")
const sessions = new Map()
const SESSION_COOKIE = "myfirstapi_session"

const app = express()
const PORT = 3000

// Membaca body JSON dari fetch()
app.use(express.json())

// Melayani file frontend (HTML, CSS, JS)
app.use(express.static(path.join(__dirname, "../public")))
app.use("/assets", express.static(path.join(__dirname, "../assets")))

function parseCookie(req) {
    const header = req.headers.cookie || ""
    return Object.fromEntries(
        header.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
            const idx = part.indexOf("=")
            return idx === -1 ? [part, ""] : [part.slice(0, idx), decodeURIComponent(part.slice(idx+1))]
        })
    )    
}

function createSession(user) {
    const token = crypto.randomBytes(32).toString("hex")
    sessions.set(token, { userId: user.id, expiresAt: Date.now() + 1000 * 60 * 60 * 4})
    return token
}

async function requireSession(req, res, next) {
    const token = parseCookie(req)[SESSION_COOKIE]
    const session = token ? sessions.get(token) : null

    if (!session || session.expiresAt < Date.now()) {
        if (token) sessions.delete(token)
        return res.status(401).json({
            message: "Sesi tidak valid atau sudah berakhir."
        })
    }

    try {
        const [rows] = await db.execute(
            "SELECT id, username, email, phone, role, status " +
            "FROM users WHERE id = ? LIMIT 1",
            [session.userId]
        )
        const user = rows[0]

        if (!user || user.status !== "active") {
            return res.status(401).json({
                message: "Akun tidak aktif atau tidak ditemukan."
            })
        }

        req.user = user
        next()
    } catch (error) {
        console.error("requireSession DB error:", error)
        return res.status(500).json({
            message: "Gagal memverifikasi sesi."
        })
    }
}

app.get("/api/me", requireSession, (req, res) => {
    return res.status(200).json({ user: req.user })
})

async function requireAdmin(req, res, next) {
    const cookies = parseCookie(req)
    const token = cookies[SESSION_COOKIE]
    const session = token ? sessions.get(token) : null
    
    if (!session || session.expiresAt < Date.now()) {
        if (token) {
            sessions.delete(token)
        }
        return res.status(401).json({
            message: "Sesi tidak valid atau sudah berakhir."
        })
    }
    try {
        const [rows] = await db.execute(
            "SELECT id, role, status FROM users WHERE id = ? LIMIT 1", 
            [session.userId]
        )

        const account = rows[0]

        if (!account || account.status !== "active") {
            return res.status(401).json({
                message: "Akun tidak aktif atau tidak ditemukan."
            })
        }

        if (account.role !== "admin") {
            return res.status(403).json({
                message: "Akses khusus Admin."
            })
        }

        req.adminUser = account
        next()
    } catch (error) {
        console.error("requireAdmin DB error:", error)
        return res.status(500).json({
            message: "Gagal memverifikasi sesi admin."
        })
    }
}

function parseUserId(rawId) {
    const id =Number(rawId)
    return Number.isInteger(id) && id > 0 ? id : null
}

async function getTargetUser(targetId) {
    const [rows] = await db.execute(
        "SELECT id, role, status FROM users WHERE id = ? LIMIT 1",[targetId]
    )
    return rows[0] || null    
}

function clearCurrentSession(req, res) {
    const token = parseCookie(req)[SESSION_COOKIE]
    if (token) {
        sessions.delete(token)
    }
    res.clearCookie(SESSION_COOKIE, {
            httpOnly: true,
            sameSite: "lax",
            path: "/"
        })
}

// Endpoint pendaftaran akun
app.post("/api/register", async (req, res) => {
    try {
        const username = (req.body.username || "").trim()
        const email = (req.body.email || "").trim().toLowerCase()
        const phoneRaw = (req.body.phone || "").trim()
        const password = (req.body.password || "")

        if(!username || !email || !password) {
            return res.status(400).json({
                message: "Username, email, dan password wajib diisi."
            })
        }

        const phone = phoneRaw === "" ? null : phoneRaw
        const passwordHash = await bcrypt.hash(password, 10)

        const [result] = await db.query(
            `INSERT INTO users (username, email, phone, password_hash, role, status) VALUES (?, ?, ?, ?, 'user', 'active')`, [username, email, phone, passwordHash]
        )

        return res.status(201).json({
            message: "Akun berhasil dibuat.",
            userId: result.insertId
        })
    }

    catch(err) {
        if(err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Username, email, atau nomor HP sudah terdaftar."
            })
        }
        
        console.error("Error register:", err)
        return res.status(500).json({
            message: "Terjadi kesalahan pada server."
        })
    }
})

app.post("/api/login", async function(req, res) {
    try {
        const identifier = String(req.body.identifier || "").trim()
        const password = String(req.body.password || "")

        if(!identifier || !password) {
            return res.status(400).json({
                message: "Username/email/no. HP dan kata sandi wajib diisi."
            })
        }

        const [rows] = await db.execute(
            `SELECT id, username, email, phone, password_hash, role, status FROM users WHERE username = ? OR email = ? OR phone = ? LIMIT 1`, [identifier, identifier.toLocaleLowerCase(), identifier]
        )

        if (rows.length === 0) {
            return res.status(401).json({
                message: "Akun tidak ditemukan atau kata sandi salah."
            })
        }

        const user = rows[0]

        if (user.status !== "active") {
            return res.status(403).json({
                message: "Akun sedang tidak aktif."
            })
        }

        const ismatch = await bcrypt.compare(password, user.password_hash)
        if (!ismatch) {
            return res.status(401).json({
                message: "Akun tidak ditemukan atau kata sandi salah."
            });
        } 

        
        const token = createSession(user)
        res.cookie(SESSION_COOKIE, token, {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            maxAge: 1000*60*60*4
        })
        return res.status(200).json({
            message: "Berhasil masuk.",
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                phone: user.phone,
                role: user.role,
                status: user.status
            }
        })
    } catch (error) {
        console.error("Login error", error)
        return res.status(500).json({
            message: "Terjadi kesalahan pada server."
        })
    }
})

app.post("/api/logout", function (req, res) {
    const token = parseCookie(req)[SESSION_COOKIE]
    if (token) {
        sessions.delete(token)
    }
    res.clearCookie(SESSION_COOKIE, {
        httpOnly: true,
        sameSite: "lax",
        path: "/"
    })
    return res.status(200).json({
        message: "Berhasil keluar."
    })
})

app.get("/api/admin/users", requireAdmin, async (req, res) => {
    try {
        const [users] = await db.execute(
            "SELECT id, username, email, phone, role, status, created_at FROM users ORDER BY id ASC"
        )
        return res.status(200).json({users})
    } catch (error) {
        console.error("Admin users error:", error)
        return res.status(500).json({
            message: "Gagal mengambil data pengguna."
        })
    }
})

app.patch("/api/admin/users/:id/status", requireAdmin, async (req, res) => {
    const targetId = parseUserId(req.params.id)
    const status = String(req.body.status || "").trim()

    if (!targetId) {
        return res.status(400).json({message: "ID pengguna tidak valid."})
    }
    if (!["active", "inactive"].includes(status)) {
        return res.status(400).json({message: "Status harus 'active' atau 'inactive'."})
    }

    try {
        const target = await getTargetUser(targetId)
        if (!target) {
            return res.status(404).json({
                message: "Pengguna tidak ditemukan."
            })
        }
        if (target.role === "admin" && target.id !== req.adminUser.id) {
            return res.status(403).json({
                message: "Tidak bisa mengubah akun sesama admin."
            })
        }

        await db.execute("UPDATE users SET status = ? WHERE id = ?", [status, targetId])

        const selfRevoke = target.id === req.adminUser.id && status !== "active"
        if (selfRevoke) {
            clearCurrentSession(req, res)
        }
        return res.status(200).json({
            message: "Status pengguna berhasil diperbarui.",
            selfRevoke
        })
    } catch (error) {
        console.error("Admin update status error:", error)
        return res.status(500).json({message: "Gagal memperbarui status pengguna."})
    }
})

app.patch("/api/admin/users/:id/role", requireAdmin, async (req, res) => {
    const targetId = parseUserId(req.params.id)
    const role = String(req.body.role || "").trim()
    const allowedRoles = ["user", "admin"]

    if (!targetId) {
        return res.status(400).json({ message: "ID pengguna tidak valid." })
    }
    if (!allowedRoles.includes(role)) {
        return res.status(400).json({ message: "Role harus 'user' atau 'admin'." })
    }

    try {
        const target = await getTargetUser(targetId)
        if (!target) {
            return res.status(404).json({
                message: "Pengguna tidak ditemukan."
            })
        }
        if (target.role === "admin" && target.id !== req.adminUser.id) {
            return res.status(403).json({
                message: "Tidak bisa mengubah akun sesama admin."
            })
        }

        await db.execute(
            "UPDATE users SET role = ? WHERE id = ?", [role, targetId]
        )

        const selfDemoted = target.id === req.adminUser.id && role !== "admin"
        if (selfDemoted) {
            clearCurrentSession(req, res)
        }
        return res.status(200).json({
            message: "Role pengguna berhasil diperbarui.",
            selfDemoted
        })
    } catch (error) {
        console.error("Admin update role error:", error)
        return res.status(500).json({ message: "Gagal memperbarui role pengguna." })
    }
})

app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
    const targetId = parseUserId(req.params.id)

    if (!targetId) {
        return res.status(400).json({ message: "ID pengguna tidak valid." })
    }

    try {
        const target = await getTargetUser(targetId)
        if (!target) return res.status(404).json({ message: "Pengguna tidak ditemukan." })
        if (target.role === "admin" && target.id !== req.adminUser.id) {
            return res.status(403).json({ message: "Tidak bisa menghapus akun sesama admin." })
        }
        
        await db.execute(
            "DELETE FROM users WHERE id = ?", [targetId]
        )
        const selfDelete = target.id === req.adminUser.id
        if (selfDelete) {
            clearCurrentSession(req, res)
        }
        return res.status(200).json({
            message: "Pengguna berhasil dihapus.",
            selfDelete
        })
    } catch (error) {
        console.error("Admin delete user error:", error)
        return res.status(500).json({ message: "Gagal menghapus pengguna." })
    }
})

app.listen(PORT, function() {
    console.log(`Server jalan di http://localhost:${PORT}`)
})