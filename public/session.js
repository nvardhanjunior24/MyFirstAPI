function hapusDataPengguna() {
    sessionStorage.removeItem("myfirstapi_user")
    sessionStorage.removeItem("myfirstapi_role")
}

function alihkanKeLogin() {
    hapusDataPengguna()
    window.location.replace("index.html")
}

function cekError401(response) {
    if (response.status === 401) {
        alihkanKeLogin()
        return true
    }
    return false
}