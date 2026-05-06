require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const { Pool } = require('pg');

// ১. ডাটাবেস কানেকশন
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const token = process.env.BOT_TOKEN;
const ADMIN_ID = parseInt(process.env.ADMIN_ID);
const bot = new TelegramBot(token, { polling: true });

console.log("🚀 Database Manager Bot is starting...");

// ২. মেইন মেনু বাটন
const mainMenu = {
  reply_markup: {
    keyboard: [
      ['📋 List Tables', '⚙️ Functions/Procedures'],
      ['📦 View Medicine', '🛠 SQL Help']
    ],
    resize_keyboard: true
  }
};

// ৩. সিকিউরিটি ফিল্টার (শুধু অ্যাডমিন এক্সেস পাবে)
const isAdmin = (msg) => msg.from.id === ADMIN_ID;

// ৪. স্টার্ট কমান্ড
bot.onText(/\/start/, (msg) => {
  if (!isAdmin(msg)) return bot.sendMessage(msg.chat.id, "🚫 Access Denied.");
  bot.sendMessage(msg.chat.id, "অ্যাডমিন প্যানেলে স্বাগতম। আপনি এখন টেলিগ্রাম থেকেই পুরো ডাটাবেস কন্ট্রোল করতে পারবেন।", mainMenu);
});

// ৫. বাটন লজিক এবং কুয়েরি হ্যান্ডলার
bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;

  if (!isAdmin(msg) || !text || text.startsWith('/start') || text.startsWith('SQL:')) return;

  try {
    if (text === '📋 List Tables') {
      const res = await pool.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`);
      let list = "📂 **Tables:**\n\n";
      res.rows.forEach((row, i) => list += `${i+1}. \`${row.table_name}\`\n`);
      bot.sendMessage(chatId, list, { parse_mode: 'Markdown' });
    }

    else if (text === '⚙️ Functions/Procedures') {
      const res = await pool.query(`SELECT routine_name, routine_type FROM information_schema.routines WHERE routine_schema = 'public'`);
      let list = "⚙️ **Functions & Procedures:**\n\n";
      res.rows.forEach(row => list += `🔹 ${row.routine_name} (${row.routine_type})\n`);
      bot.sendMessage(chatId, list || "None found.", { parse_mode: 'Markdown' });
    }

    else if (text === '📦 View Medicine') {
      const res = await pool.query('SELECT * FROM "Medicine" LIMIT 10');
      let stock = "📋 **Medicine Stock (Top 10):**\n\n";
      res.rows.forEach(item => stock += `🆔 ${item.id} | 💊 ${item['Medicine Name']} | 💰 ${item.Price}\n`);
      bot.sendMessage(chatId, stock || "No data in Medicine table.");
    }

    else if (text === '🛠 SQL Help') {
      const help = "💡 **SQL কমান্ডের উদাহরণ:**\n\n" +
                   "1️⃣ **টেবিল তৈরি:**\n`SQL: CREATE TABLE Users (id serial, name text);` \n\n" +
                   "2️⃣ **ফাংশন তৈরি:**\n`SQL: CREATE FUNCTION my_func()...` \n\n" +
                   "3️⃣ **ডাটা ডিলিট:**\n`SQL: DROP TABLE table_name;`";
      bot.sendMessage(chatId, help, { parse_mode: 'Markdown' });
    }

  } catch (err) {
    bot.sendMessage(chatId, "❌ Error: " + err.message);
  }
});

// ৬. ইউনিভার্সাল SQL এক্সিকিউটর (এটিই সবচেয়ে পাওয়ারফুল অংশ)
bot.onText(/^SQL: (.+)/s, async (msg, match) => {
  if (!isAdmin(msg)) return;
  const chatId = msg.chat.id;
  const query = match[1];

  try {
    const res = await pool.query(query);
    
    if (res.command === 'SELECT') {
      const result = JSON.stringify(res.rows, null, 2);
      if (result.length > 4000) {
        bot.sendMessage(chatId, "✅ Query successful, but data too large.");
      } else {
        bot.sendMessage(chatId, `📊 **Result:**\n\`\`\`json\n${result}\n\`\`\``, { parse_mode: 'Markdown' });
      }
    } else {
      bot.sendMessage(chatId, `✅ Success: ${res.command} executed.`);
    }
  } catch (err) {
    bot.sendMessage(chatId, `❌ SQL Error:\n${err.message}`);
  }
});

// Polling Error
bot.on('polling_error', (err) => console.log("Token Error or Network Issue:", err.message));
