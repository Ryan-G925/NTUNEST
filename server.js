// server.js
const express = require("express");
const session = require("express-session");
const bodyParser = require("body-parser");
const mysql = require("mysql2");
const bcrypt = require("bcrypt");
const path = require("path");
const multer = require("multer");

const app = express();
const PORT = 3000;

// 配置 MySQL
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "", // TODO: 修改为你的真实密码
  database: "ntunest"
});

db.connect(err => {
  if (err) throw err;
  console.log("✅ MySQL connected");
});

// 中间件
app.use(bodyParser.urlencoded({ extended: true }));
app.use(session({
  secret: "ntunest-secret",
  resave: false,
  saveUninitialized: true
}));

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static("public"));

// 配置 multer 上传目录
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, "public", "uploads"));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

// ========== 登录注册 ==========
app.get("/", (req, res) => {
  if (req.session.user) return res.redirect("/home");
  res.render("login");
});

app.get("/register", (req, res) => {
  res.render("register");
});

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const sql = "SELECT * FROM users WHERE username = ?";
  db.query(sql, [username], async (err, result) => {
    if (err) throw err;
    if (result.length === 0) return res.send("❌ 用户不存在");
    const user = result[0];
    const match = await bcrypt.compare(password, user.password);
    if (match) {
      req.session.user = user;
      res.redirect("/home");
    } else {
      res.send("❌ 密码错误");
    }
  });
});

app.post("/register", async (req, res) => {
  const { username, password } = req.body;
  const hashed = await bcrypt.hash(password, 10);
  const sql = "INSERT INTO users (username, password) VALUES (?, ?)";
  db.query(sql, [username, hashed], (err) => {
    if (err) {
      console.error(err);
      return res.send("❌ 注册失败");
    }
    res.redirect("/");
  });
});

// ========== 主页 ==========
app.get("/home", (req, res) => {
  if (!req.session.user) return res.redirect("/");
  db.query("SELECT * FROM topics", (err, topics) => {
    if (err) throw err;
    res.render("home", { user: req.session.user, topics });
  });
});

// ========== 话题页 ==========
app.get("/topic/:name", (req, res) => {
  if (!req.session.user) return res.redirect("/");
  const topicName = req.params.name;
  db.query("SELECT * FROM topics WHERE name=?", [topicName], (err, rows) => {
    if (err) throw err;
    if (rows.length === 0) return res.send("❌ 话题不存在");
    const topic = rows[0];
    db.query(
      "SELECT posts.*, users.username FROM posts JOIN users ON posts.user_id=users.id WHERE topic_id=? ORDER BY created_at DESC",
      [topic.id],
      (err, posts) => {
        if (err) throw err;
        res.render("topic", { user: req.session.user, topic, posts });
      }
    );
  });
});

// 发帖接口（支持文件上传）
app.post("/topic/:name/post", upload.single("media"), (req, res) => {
  if (!req.session.user) return res.redirect("/");
  const topicName = req.params.name;
  const { content } = req.body;
  const mediaPath = req.file ? "/uploads/" + req.file.filename : null;

  db.query("SELECT * FROM topics WHERE name=?", [topicName], (err, rows) => {
    if (err) throw err;
    if (rows.length === 0) return res.send("❌ 话题不存在");
    const topic = rows[0];
    db.query(
      "INSERT INTO posts (user_id, topic_id, content, media_path) VALUES (?, ?, ?, ?)",
      [req.session.user.id, topic.id, content, mediaPath],
      (err) => {
        if (err) {
          console.error(err);
          return res.send("❌ 发帖失败");
        }
        res.redirect("/topic/" + topicName);
      }
    );
  });
});

// 退出
app.get("/logout", (req, res) => {
  req.session.destroy();
  res.redirect("/");
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
