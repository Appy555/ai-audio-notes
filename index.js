import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import cors from "cors";
import mongoose from "mongoose";
import OpenAI from "openai";

dotenv.config();

// =======================
// ✅ OpenAI Setup
// =======================
const openai = new OpenAI({
    apiKey: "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",
});

// =======================
// ✅ MongoDB
// =======================
mongoose
    .connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/ai-notes")
    .then(() => console.log("MongoDB Connected ✅"))
    .catch((err) => console.log(err));

// =======================
// ✅ Schema
// =======================
const noteSchema = new mongoose.Schema({
    text: String,
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

const Note = mongoose.model("Note", noteSchema);

// =======================
// ✅ Ensure uploads folder
// =======================
if (!fs.existsSync("uploads")) {
    fs.mkdirSync("uploads");
}

// =======================
// ✅ Multer Storage FIXED
// =======================
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, "uploads/");
    },
    filename: function (req, file, cb) {
        const ext = path.extname(file.originalname); // .mp3, .wav
        const filename = Date.now() + ext;
        cb(null, filename);
    },
});

const upload = multer({
    storage,
    limits: {
        fileSize: 20 * 1024 * 1024, // 20MB
    },
});

// =======================
// ✅ Express App
// =======================
const app = express();
app.use(cors());
app.use(express.json());

// =======================
// ✅ HEALTH CHECK
// =======================
app.get("/", (req, res) => {
    res.send("API is running 🚀");
});

// =======================
// ✅ AUDIO → TEXT API
// =======================
app.post("/audio", upload.single("audio"), async (req, res) => {
    let filePath;

    try {
        if (!req.file) {
            return res.status(400).json({ error: "No file uploaded" });
        }

        console.log("Original:", req.file.originalname);
        console.log("MIME:", req.file.mimetype);
        console.log("Saved:", req.file.path);

        // ✅ Validate audio
        if (!req.file.mimetype.startsWith("audio")) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: "Only audio files allowed" });
        }

        filePath = req.file.path;

        // =======================
        // 🔥 Whisper Call
        // =======================
        const transcription = await openai.audio.transcriptions.create({
            file: fs.createReadStream(filePath),
            model: "whisper-1",
        });

        const text = transcription.text;

        // =======================
        // 💾 Save DB
        // =======================
        const savedNote = await Note.create({ text });

        // =======================
        // 🧹 Cleanup
        // =======================
        fs.unlinkSync(filePath);

        return res.json({
            success: true,
            text,
            id: savedNote._id,
        });
    } catch (err) {
        console.error("ERROR:", err.message);

        // 🧹 cleanup if failed
        if (filePath && fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        return res.status(500).json({
            success: false,
            error: err.message,
        });
    }
});

// =======================
// ✅ GET NOTES
// =======================
app.get("/notes", async (req, res) => {
    const notes = await Note.find().sort({ createdAt: -1 });
    res.json(notes);
});

// =======================
// ✅ DELETE NOTE
// =======================
app.delete("/notes/:id", async (req, res) => {
    await Note.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
});

// =======================
// ✅ START SERVER
// =======================
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running 🚀 http://localhost:${PORT}`);
});