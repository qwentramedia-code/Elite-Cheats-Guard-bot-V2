const { Client, GatewayIntentBits, Partials, PermissionsBitField } = require("discord.js");
const fs = require("fs");
require("dotenv").config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildBans
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

// === AYARLAR ===
const prefix = "!";
const whitelistFile = "whitelist.json";
const logKanalID = "1435908380463075359";
const jailRolID = "1435906421001687101";
const komutYoneticiRolID = "1434460575475175535"; // Komutları kullanabilecek rol

// Dosya kontrolü
if (!fs.existsSync(whitelistFile)) fs.writeFileSync(whitelistFile, JSON.stringify([]));
let whitelist = JSON.parse(fs.readFileSync(whitelistFile));

// === KÜFÜR & REKLAM KELİMELERİ ===
const badWords = [
  "amk","aq","orospu","sikerim","mk","mal","piç","sg","yarrak","göt","ananı","sik",
  "amına","orosbu","pezevenk","gerizekalı","aptal","salak","sikeyim","siktir","oc","oç","oe"
];
const reklamLinkleri = ["discord.gg", "http", "https", ".com", ".net", ".xyz", ".org", ".gg"];

let kufurEngel = true;
let reklamEngel = true;

// === BOT GİRİŞ ===
client.on("ready", () => {
  console.log(`✅ ${client.user.tag} olarak giriş yapıldı!`);
});

// === KOMUTLAR ===
client.on("messageCreate", async (message) => {
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith(prefix)) return;

  const args = message.content.slice(prefix.length).trim().split(/ +/);
  const cmd = args.shift().toLowerCase();
  const member = message.member;

  // Sadece belirli roldekiler kullanabilir
  if (!member.roles.cache.has(komutYoneticiRolID))
    return message.reply("❌ Bu komutu kullanma iznin yok.");

  if (cmd === "küfür-engel") {
    if (args[0] === "aç") kufurEngel = true, message.reply("✅ Küfür engelleme açıldı.");
    else if (args[0] === "kapa") kufurEngel = false, message.reply("🚫 Küfür engelleme kapatıldı.");
    else message.reply("Kullanım: `!küfür-engel aç` veya `!küfür-engel kapa`");
  }

  if (cmd === "reklam-engel") {
    if (args[0] === "aç") reklamEngel = true, message.reply("✅ Reklam engelleme açıldı.");
    else if (args[0] === "kapa") reklamEngel = false, message.reply("🚫 Reklam engelleme kapatıldı.");
    else message.reply("Kullanım: `!reklam-engel aç` veya `!reklam-engel kapa`");
  }

  if (cmd === "whitelist") {
    const sub = args.shift();
    if (sub === "ekle") {
      const id = args[0];
      const yetki = args[1] || "normal";
      if (!id) return message.reply("❌ Kullanıcı ID girmelisin. `!whitelist ekle <id> <yetki>`");
      if (whitelist.find(w => w.id === id)) return message.reply("⚠️ Bu kullanıcı zaten whitelist'te.");
      whitelist.push({ id, yetki });
      fs.writeFileSync(whitelistFile, JSON.stringify(whitelist, null, 2));
      message.reply(`✅ <@${id}> whitelist'e **${yetki}** yetkisiyle eklendi.`);
    } 
    else if (sub === "sil") {
      const id = args[0];
      whitelist = whitelist.filter(w => w.id !== id);
      fs.writeFileSync(whitelistFile, JSON.stringify(whitelist, null, 2));
      message.reply(`🗑️ <@${id}> whitelist'ten silindi.`);
    } 
    else if (sub === "liste") {
      if (whitelist.length === 0) return message.reply("📭 Whitelist boş.");
      const list = whitelist.map(w => `<@${w.id}> — ${w.yetki}`).join("\n");
      message.reply(`📋 **Whitelist Listesi:**\n${list}`);
    } 
    else {
      message.reply("Kullanım: `!whitelist ekle/sil/liste`");
    }
  }
});

// === KÜFÜR & REKLAM KORUMA ===
client.on("messageCreate", async (message) => {
  if (!message.guild || message.author.bot) return;
  const isWhitelisted = whitelist.some(w => w.id === message.author.id);
  if (isWhitelisted) return;

  // Küfür
  if (kufurEngel && badWords.some(w => message.content.toLowerCase().includes(w))) {
    await message.delete().catch(() => {});
    const log = message.guild.channels.cache.get(logKanalID);
    if (log) log.send(`🚫 ${message.author} küfür etti: ${message.content}`);
    
    message.member.kufurUyari = (message.member.kufurUyari || 0) + 1;
    const uyarı = message.member.kufurUyari;

    if (uyarı <= 2) {
      message.channel.send(`${message.author} lütfen küfür etmeyin! (${uyarı}/2 uyarı)`);
    } else {
      const dakika = (uyarı - 2) * 5;
      message.channel.send(`${message.author} küfür etmeye devam ettiği için ${dakika} dakika timeout aldı.`);
      await message.member.timeout(dakika * 60 * 1000, "Küfür (artarak timeout)");
    }
  }

  // Reklam
  if (reklamEngel && reklamLinkleri.some(l => message.content.toLowerCase().includes(l))) {
    await message.delete().catch(() => {});
    const log = message.guild.channels.cache.get(logKanalID);
    if (log) log.send(`📢 ${message.author} reklam yaptı: ${message.content}`);
    message.channel.send(`${message.author}, reklam yapmak yasak!`);
  }

  // Everyone / here
  if (message.mentions.everyone && !isWhitelisted) {
    const log = message.guild.channels.cache.get(logKanalID);
    await message.delete().catch(() => {});
    await cezalandir(message.member, message.guild, "Everyone/Here atma");
    if (log) log.send(`⚠️ ${message.author} everyone attı, jail'e gönderildi.`);
  }
});

// === GUARD OLAYLARI ===
const cezalandir = async (member, guild, sebep) => {
  try {
    await member.roles.set([]);
    await member.roles.add(jailRolID);
    const log = guild.channels.cache.get(logKanalID);
    if (log) log.send(`🚨 ${member.user.tag} (${member.id}) **${sebep}** nedeniyle jail'e gönderildi.`);
  } catch (err) {
    console.log("Cezalandırma hatası:", err);
  }
};

client.on("roleCreate", async (role) => {
  const entry = await role.guild.fetchAuditLogs({ type: 30 }).then(a => a.entries.first());
  if (!entry) return;
  const yapan = entry.executor;
  if (!whitelist.some(w => w.id === yapan.id))
    cezalandir(role.guild.members.cache.get(yapan.id), role.guild, "Rol oluşturma");
});

client.on("roleDelete", async (role) => {
  const entry = await role.guild.fetchAuditLogs({ type: 32 }).then(a => a.entries.first());
  if (!entry) return;
  const yapan = entry.executor;
  if (!whitelist.some(w => w.id === yapan.id))
    cezalandir(role.guild.members.cache.get(yapan.id), role.guild, "Rol silme");
});

client.on("channelCreate", async (ch) => {
  const entry = await ch.guild.fetchAuditLogs({ type: 10 }).then(a => a.entries.first());
  if (!entry) return;
  const yapan = entry.executor;
  if (!whitelist.some(w => w.id === yapan.id))
    cezalandir(ch.guild.members.cache.get(yapan.id), ch.guild, "Kanal oluşturma");
});

client.on("channelDelete", async (ch) => {
  const entry = await ch.guild.fetchAuditLogs({ type: 12 }).then(a => a.entries.first());
  if (!entry) return;
  const yapan = entry.executor;
  if (!whitelist.some(w => w.id === yapan.id))
    cezalandir(ch.guild.members.cache.get(yapan.id), ch.guild, "Kanal silme");
});

client.on("guildBanAdd", async (ban) => {
  const entry = await ban.guild.fetchAuditLogs({ type: 22 }).then(a => a.entries.first());
  if (!entry) return;
  const yapan = entry.executor;
  const wl = whitelist.find(w => w.id === yapan.id);
  if (!wl || (wl.yetki !== "ban" && wl.yetki !== "yönetici"))
    cezalandir(ban.guild.members.cache.get(yapan.id), ban.guild, "Ban atma");
});

client.on("guildMemberRemove", async (member) => {
  const entry = await member.guild.fetchAuditLogs({ type: 20 }).then(a => a.entries.first());
  if (!entry) return;
  const yapan = entry.executor;
  const wl = whitelist.find(w => w.id === yapan.id);
  if (!wl || (wl.yetki !== "kick" && wl.yetki !== "yönetici"))
    cezalandir(member.guild.members.cache.get(yapan.id), member.guild, "Kick atma");
});

client.login(process.env.TOKEN);
