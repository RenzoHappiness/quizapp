// server.js - Quiz Backend mit externen APIs und eigener Datenbank
const express = require('express');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3002;

require('dotenv').config();

app.use(cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:5500', 'http://localhost:5500', 'file://'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));



// Externe APIs entfernt – Backend arbeitet nur mit lokalen Fragen

let localQuestions = [];

async function loadLocalQuestions() {
    try {
        const data = await fs.readFile(path.join(__dirname, 'questions.json'), 'utf8');
        localQuestions = JSON.parse(data);
        console.log(`Lokale Fragen geladen: ${localQuestions.length}`);
    } catch (error) {
        console.log('Keine lokalen Fragen gefunden, erstelle Beispieldaten...');
        await createSampleQuestions();
    }
}

async function createSampleQuestions() {
    const sampleQuestions = [
        {
            id: 1,
            question: "Welche Programmiersprache wurde von Guido van Rossum entwickelt?",
            options: ["Java", "Python", "JavaScript", "C++"],
            correct: 1,
            difficulty: "medium",
            category: "Programmierung",
            ageGroup: "adults",
            source: "local"
        },
        {
            id: 2,
            question: "Was bedeutet 'HTTP' in der Webentwicklung?",
            options: ["Hypertext Transfer Protocol", "High Tech Transfer Protocol", "Home Text Transfer Protocol", "Hyperlink Text Protocol"],
            correct: 0,
            difficulty: "easy",
            category: "Web Development",
            ageGroup: "adults",
            source: "local"
        },
        {
            id: 3,
            question: "Welches Tier ist das schnellste Landtier?",
            options: ["Löwe", "Gepard", "Antilope", "Pferd"],
            correct: 1,
            difficulty: "easy",
            category: "Tiere",
            ageGroup: "kids",
            source: "local"
        },
        {
            id: 4,
            question: "Was ist 8 × 7?",
            options: ["54", "56", "58", "60"],
            correct: 1,
            difficulty: "medium",
            category: "Mathematik",
            ageGroup: "kids",
            source: "local"
        }
    ];
    
    localQuestions = sampleQuestions;
    await fs.writeFile(path.join(__dirname, 'questions.json'), JSON.stringify(sampleQuestions, null, 2));
    console.log('Beispiel-Fragen erstellt');
}

// Externe Fetch-Helper entfernt

// ===== UTILITY FUNKTIONEN =====

function decodeHtml(html) {
    const txt = {
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#039;': "'",
        '&#x27;': "'",
        '&#x2F;': '/',
        '&#x60;': '`',
        '&#x3D;': '='
    };
    return html.replace(/&[#\w]+;/g, (match) => txt[match] || match);
}

function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// ===== API ROUTES =====

// Gemischte Fragen aus allen Quellen
app.get('/api/questions', async (req, res) => {
    try {
        const {
            amount = 10,
            difficulty,
            category,
            ageGroup,
            source = 'mixed' // 'local', 'opentrivia', 'triviaapi', 'quizapi', 'mixed'
        } = req.query;

        let allQuestions = [];

        // Lokale Fragen
        if (source === 'local' || source === 'mixed') {
            let filteredLocal = localQuestions;
            if (difficulty) filteredLocal = filteredLocal.filter(q => q.difficulty === difficulty);
            if (category) filteredLocal = filteredLocal.filter(q => q.category.toLowerCase().includes(category.toLowerCase()));
            if (ageGroup) filteredLocal = filteredLocal.filter(q => q.ageGroup === ageGroup);
            allQuestions.push(...filteredLocal);
        }

        // Externe APIs entfernt – nur lokale Fragen werden verwendet

        // Mische und limitiere
        const shuffledQuestions = shuffleArray(allQuestions);
        const selectedQuestions = shuffledQuestions.slice(0, parseInt(amount));

        res.json({
            success: true,
            count: selectedQuestions.length,
            questions: selectedQuestions,
            sources: [...new Set(selectedQuestions.map(q => q.source))]
        });

    } catch (error) {
        console.error('API Fehler:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Spezifische API-Quellen
// Externe Endpunkte entfernt

// Kategorien abrufen
app.get('/api/categories', (req, res) => {
    const categories = [...new Set(localQuestions.map(q => q.category))];
    res.json({ success: true, categories });
});

// Statistiken
app.get('/api/stats', (req, res) => {
    const stats = {
        totalQuestions: localQuestions.length,
        categories: [...new Set(localQuestions.map(q => q.category))].length,
        difficulties: [...new Set(localQuestions.map(q => q.difficulty))],
        ageGroups: [...new Set(localQuestions.map(q => q.ageGroup))],
        sources: ['local']
    };
    res.json({ success: true, stats });
});

// Neue Frage hinzufügen (für Content-Management)
app.post('/api/questions', async (req, res) => {
    try {
        const { question, options, correct, difficulty, category, ageGroup } = req.body;
        
        const newQuestion = {
            id: Date.now(),
            question,
            options,
            correct: parseInt(correct),
            difficulty,
            category,
            ageGroup,
            source: 'local',
            createdAt: new Date().toISOString()
        };
        
        localQuestions.push(newQuestion);
        await fs.writeFile(path.join(__dirname, 'questions.json'), JSON.stringify(localQuestions, null, 2));
        
        res.json({ success: true, question: newQuestion });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Health Check
app.get('/api/health', (req, res) => {
    res.json({ 
        success: true, 
        message: 'Quiz API is running',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

// ===== SERVER START =====
app.listen(PORT, async () => {
    console.log(`🚀 Quiz Backend läuft auf Port ${PORT}`);
    console.log(`📚 API Endpunkte:`);
    console.log(`   GET  /api/questions - Gemischte Fragen aus allen Quellen`);
    console.log(`   GET  /api/questions/trivia - Open Trivia Database`);
    console.log(`   GET  /api/questions/tech - Tech-fokussierte Fragen`);
    console.log(`   GET  /api/categories - Verfügbare Kategorien`);
    console.log(`   GET  /api/stats - API Statistiken`);
    console.log(`   POST /api/questions - Neue Frage hinzufügen`);
    console.log(`   GET  /api/health - Health Check`);
    
    await loadLocalQuestions();
});

module.exports = app;