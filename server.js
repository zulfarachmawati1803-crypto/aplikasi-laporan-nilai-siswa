
const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const multer = require('multer');
const methodOverride = require('method-override');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 5000;

const db = new sqlite3.Database(path.join(__dirname, 'data.db'));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride('_method'));
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use(session({
  store: new SQLiteStore({ db: 'sessions.db', dir: __dirname }),
  secret: 'sage-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 8 } // 8 hours
}));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const expressLayouts = require('express-ejs-layouts');
app.use(expressLayouts);
app.set('layout', 'layout');

app.use((req, res, next) => {
  res.locals.title = "Aplikasi Laporan Nilai"; // default
  res.locals.user = req.session.user;          // biar user selalu ada
  next();
});

app.use((req, res, next) => {
  res.locals.page = req.path.replace("/", ""); 
  // contoh: "/register" => "register", "/login" => "login"
  if (res.locals.page === "") res.locals.page = "dashboard"; 
  next();
});

// Middleware untuk pesan sekali pakai
app.use((req, res, next) => {
  res.locals.message = req.session.message;
  delete req.session.message;
  next();
});

// Konfigurasi upload
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, 'uploads')); // folder tujuan
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname)); // nama unik
  }
});

const upload = multer({ storage: storage });

// Middleware cek role admin
function isAdmin(req, res, next) {
  if (req.session.user && req.session.user.role === "admin") {
    next();
  } else {
    res.status(403).send("Akses ditolak!");
  }
}

// Halaman daftar akun
app.get("/users", isAdmin, (req, res) => {
  db.all("SELECT id, username, role, nama FROM users", [], (err, rows) => {
    if (err) {
      console.error(err);
      req.session.message = { type: "error", text: "Gagal hapus akun!" };
      return res.redirect("/users");
    }
    res.render("users", { users: rows });
  });
});

// Hapus akun
app.post("/users/delete/:id", isAdmin, (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM users WHERE id = ?", [id], (err) => {
    if (err) {
      console.error(err);
      return res.status(500).send("Gagal hapus akun");
    }
    res.redirect("/users");
  });
});

// Form edit akun
app.get("/users/edit/:id", isAdmin, (req, res) => {
  const id = req.params.id;
  db.get("SELECT id, username, nama, role FROM users WHERE id = ?", [id], (err, row) => {
    if (err) {
      console.error(err);
      req.session.message = { type: "error", text: "Database Error!" };
      return res.redirect("/users");
    }
    res.render("edituser", { user: row });
  });
});

// Proses edit akun
app.post("/users/edit/:id", isAdmin, (req, res) => {
  const id = req.params.id;
  const { username, nama, role } = req.body;
  db.run(
    "UPDATE users SET username = ?, nama = ?, role = ? WHERE id = ?",
    [username, nama, role, id],
    (err) => {
      if (err) {
        console.error(err);
        req.session.message = { type: "error", text: "Gagal update akun!" };
        return res.redirect("/users");
      }
      req.session.message = { type: "success", text: "Akun berhasil di update!" };
      res.redirect("/users");
    }
  );
});

// Tambah akun baru
app.post("/users", isAdmin, async (req, res) => {
  const { username, password_hash, role, nama } = req.body;

  try {
    const hashedPassword = await bcrypt.hash(password_hash, 10);

    db.run(
      "INSERT INTO users (username, password_hash, role, nama) VALUES (?, ?, ?, ?)",
      [username, hashedPassword, role, nama],
      (err) => {
        if (err) {
          console.error(err);
          req.session.message = { type: "error", text: "Gagal tambah akun!" };
          return res.redirect("/users");
        }
        req.session.message = { type: "success", text: "Akun berhasil ditambahkan!" };
        res.redirect("/users");
      }
    );
  } catch (err) {
    console.error(err);
    res.status(500).send("Error server");
  }
});

function ensureAuth(req, res, next) {
  if (req.session.user) return next();
  res.redirect('/login');
}

function ensureRole(role) {
  return (req, res, next) => {
    if (req.session.user && req.session.user.role === role) return next();
    res.status(403).send('Forbidden');
  };
}

// Helpers to count genders
function countByGender(table, cb) {
  db.all(`SELECT gender, COUNT(*) as total FROM ${table} GROUP BY gender`, (err, rows) => {
    if (err) return cb(err);
    const result = { L: 0, P: 0 };
    rows.forEach(r => { result[r.gender] = r.total; });
    cb(null, result);
  });
}

app.use((req, res, next) => {
  res.locals.title = "Aplikasi Laporan Nilai";
  next();
});

app.use((req, res, next) => {
  res.locals.user = req.session.user || null; 
  next();
});


app.get('/login', (req, res) => {
  res.render('login', { error: null, success: null, layout: false });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body;
  db.get("SELECT * FROM users WHERE username = ?", [username], (err, user) => {
    if (err || !user) return res.render('login', { error: 'User tidak ditemukan', layout:false });
    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.render('login', { error: 'Password salah', layout: false });
    }
    req.session.user = user;

    // 🔑 arahkan sesuai role
    if (user.role === "admin") {
      res.redirect("/dashboard"); 
    } else if (user.role === "guru") {
      res.redirect("/raport"); // guru langsung ke daftar raport
    } else {
      res.redirect("/dashboard");
    }
  });
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

app.get('/dashboard', ensureAuth, (req, res) => {
  countByGender('teachers', (errT, t) => {
    countByGender('students', (errS, s) => {
      res.render('dashboard', { user: req.session.user, t, s });
    });
  });
});

// Teachers CRUD
app.get('/teachers', ensureAuth, (req, res) => {
  db.all("SELECT * FROM teachers ORDER BY nama", (err, rows) => {
    res.render('teachers', { user: req.session.user, rows });
  });
});

app.post('/teachers', ensureAuth, upload.single('foto'), (req, res) => {
  const { nik, nama, ttl, alamat, gender } = req.body;
  const foto = req.file ? '/uploads/' + req.file.filename : null;
   db.run("INSERT INTO teachers(nik,nama,ttl,alamat,foto,gender) VALUES (?,?,?,?,?,?)",
    [nik, nama, ttl, alamat, foto, gender || 'L'], (err) => {
      if (err) {
        req.session.message = { type: "error", text: "Gagal menambahkan guru!" };
      } else {
        req.session.message = { type: "success", text: "Guru berhasil ditambahkan!" };
      }
      res.redirect('/teachers');
    });
});

app.post('/teachers/:id', ensureAuth, upload.single('foto'), (req, res) => {
  const { id } = req.params;
  const { nik, nama, ttl, alamat, gender } = req.body;
  const foto = req.file ? '/uploads/' + req.file.filename : req.body.existingFoto || null;
  db.run("UPDATE teachers SET nik=?, nama=?, ttl=?, alamat=?, foto=?, gender=? WHERE id=?",
    [nik, nama, ttl, alamat, foto, gender, id], (err) => {
      if (err) {
        req.session.message = { type: "error", text: "Gagal update guru!" };
      } else {
        req.session.message = { type: "success", text: "Guru berhasil di update!" };
      }
      res.redirect('/teachers');
    });
});

app.post('/teachers/:id/delete', ensureAuth, (req, res) => {
   db.run("DELETE FROM teachers WHERE id=?", [req.params.id], (err) => {
    if (err) {
      req.session.message = { type: "error", text: "Gagal menghapus guru!" };
    } else {
      req.session.message = { type: "success", text: "Guru berhasil dihapus!" };
    }
    res.redirect('/teachers');
  });
});

// Students CRUD
const KELAS_OPTIONS = ["PaudQu A","PaudQu B","TPQ 1","TPQ 2","MDT 1","MDT 2","MDT 3","MDT 4"];

app.get('/students', ensureAuth, (req, res) => {
  db.all("SELECT * FROM students ORDER BY kelas, nama", (err, rows) => {
    res.render('students', { user: req.session.user, rows, kelasOptions: KELAS_OPTIONS });
  });
});

app.post('/students', ensureAuth, upload.single('foto'), (req, res) => {
  const { nis, nama, kelas, ttl, alamat, gender } = req.body;
  const foto = req.file ? '/uploads/' + req.file.filename : null;
  db.run("INSERT INTO students(nis,nama,kelas,ttl,alamat,foto,gender) VALUES (?,?,?,?,?,?,?)",
    [nis, nama,kelas, ttl, alamat, foto, gender || 'L'], (err) => {
      if (err) {
        req.session.message = { type: "error", text: "Gagal menambah siswa!" };
      } else {
        req.session.message = { type: "success", text: "Siswa berhasil ditambahkan!" };
      }
      res.redirect('/students');
    });
});

app.post('/students/:id', ensureAuth, upload.single('foto'), (req, res) => {
  const { id } = req.params;
  const { nis, nama, kelas, ttl, alamat, gender } = req.body;
  const foto = req.file ? '/uploads/' + req.file.filename : req.body.existingFoto || null;
   db.run("UPDATE students SET nis=?, nama=?, kelas=?, ttl=?, alamat=?, foto=?, gender=? WHERE id=?",
    [nis, nama, kelas, ttl, alamat, foto, gender, id], (err) => {
      if (err) {
        req.session.message = { type: "error", text: "Gagal update siswa!" };
      } else {
        req.session.message = { type: "success", text: "Siswa berhasil di update!" };
      }
      res.redirect('/students');
    });
});

app.post('/students/:id/delete', ensureAuth, (req, res) => {
  db.run("DELETE FROM students WHERE id=?", [req.params.id], (err) => {
    if (err) {
      req.session.message = { type: "error", text: "Gagal menghapus siswa!" };
    } else {
      req.session.message = { type: "success", text: "Siswa berhasil dihapus!" };
    }
    res.redirect('/students');
  });
});

// Grades
app.get('/grades', ensureAuth, (req, res) => {
  db.all("SELECT * FROM students ORDER BY nama", (err, students) => {
    db.all("SELECT g.*, s.nama as siswa_nama, s.kelas FROM grades g JOIN students s ON s.id=g.student_id ORDER BY s.nama", (err2, rows) => {
      res.render('grades', { user: req.session.user, students, rows });
    });
  });
});

app.post('/grades', ensureAuth, (req, res) => {
  const { student_id, mapel, nilai, semester, tahun } = req.body;
  db.run("INSERT INTO grades(student_id, mapel, nilai, semester, tahun) VALUES (?,?,?,?,?)",
    [student_id, mapel, nilai, semester, tahun], (err) => {
      if (err) {
        req.session.message = { type: "error", text: "Gagal menambah nilai!" };
      } else {
        req.session.message = { type: "success", text: "Nilai berhasil ditambahkan!" };
      }
      res.redirect('/grades');
    });
});

app.post('/grades/:id/delete', ensureAuth, (req, res) => {
  db.run("DELETE FROM grades WHERE id=?", [req.params.id], (err) => {
    if (err) {
      req.session.message = { type: "error", text: "Gagal menghapus nilai!" };
    } else {
      req.session.message = { type: "success", text: "Nilai berhasil dihapus!" };
    }
    res.redirect('/grades');
  });
});

// daftar siswa untuk pilih raport
app.get('/raport', ensureAuth, (req, res) => {
  db.all("SELECT * FROM students", (err, students) => {
    if (err) return res.status(500).send("Database error: " + err);

    res.render("raport_index", {
      user: req.session.user,
      students
    });
  });
});

// detail raport per siswa
app.get('/grades/raport/:id', ensureAuth, (req, res) => {
  const studentId = req.params.id;

  db.get("SELECT * FROM students WHERE id = ?", [studentId], (err, student) => {
    if (err) return res.status(500).send("Database error: " + err);
    if (!student) return res.status(404).send("Siswa tidak ditemukan");

    db.all("SELECT * FROM grades WHERE student_id = ?", [studentId], (err, grades) => {
      if (err) return res.status(500).send("Database error: " + err);

      res.render("raport", {
        student,
        grades
      });
    });
  });
});

// Start
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

app.get("/cek-kolom/:tabel", (req, res) => {
  const tabel = req.params.tabel;
  db.all(`PRAGMA table_info(${tabel})`, (err, rows) => {
    if (err) return res.send("Error: " + err.message);
    res.json(rows);
  });
});

app.get("/", (req, res) => {
  if (!req.session.user) {
    return res.redirect("/login"); // kalau belum login
  }
  if (req.session.user.role === "admin") {
    return res.redirect("/dashboard");
  } else {
    return res.redirect("/guru/dashboard");
  }
});

// Halaman form registrasi (opsional, kalau mau pakai EJS)
app.get("/register", (req, res) => {
  res.render("register", { error: null, layout: false });
});

// Proses simpan akun baru
app.post("/register", async (req, res) => {
  const { username, password, role, nama } = req.body;

  try {
    // hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // simpan ke database
    const sql = `INSERT INTO users (username, password, role, nama) VALUES (?, ?, ?, ?)`;
    db.run(sql, [username, hashedPassword, role, nama], (err) => {
      if (err) {
        return res.render("register", { 
          layout: false,
          error: "Gagal membuat akun. Username mungkin sudah terdaftar.", 
          success: null 
        });
      }
      res.render("login", { 
        layout: false,
        error: null, 
        success: "Akun berhasil dibuat! Silakan login." 
      });
    });

  } catch (err) {
    res.render("register", { 
      layout: false,
      error: "Terjadi kesalahan saat membuat akun.", 
      success: null 
    });
  }
});