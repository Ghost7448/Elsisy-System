require("dotenv").config();

process.on('unhandledRejection', (e) => {
  console.error('[Unhandled]', (e && e.message) || e);
});


const {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    SlashCommandBuilder,
    REST,
    Routes,
    PermissionFlagsBits
} = require("discord.js");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// ===========================
// الإعدادات
// ===========================

const WELCOME_CHANNEL_ID = "1529144229396353174";
const RULES_CHANNEL_ID = "1529144219996786888";

const TOKEN = process.env.TOKEN;
const CHANNEL_ID = process.env.CHANNEL_ID;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

// Discord role allowed to enter the protected voice room (role ID in .env)
const VOICE_ALLOWED_ROLE_ID = process.env.VOICE_ALLOWED_ROLE_ID;

const VOICE_CHANNEL_ID = "1540356521043697745";

// This user may move members out of the protected room without restrictions.
const VOICE_MOVE_EXEMPT_USER_ID = "414139047309475851";

// Voice protection logs (set these in the hosting provider's environment variables).
const VOICE_LOG_GUILD_ID = process.env.VOICE_LOG_GUILD_ID;
const VOICE_LOG_CHANNEL_ID = process.env.VOICE_LOG_CHANNEL_ID;

async function sendVoiceProtectionLog(embed) {
    if (!VOICE_LOG_GUILD_ID || !VOICE_LOG_CHANNEL_ID) {
        console.warn("[VOICE GUARD] Logs are disabled. Set VOICE_LOG_GUILD_ID and VOICE_LOG_CHANNEL_ID in .env.");
        return;
    }

    try {
        const logGuild = await client.guilds.fetch(VOICE_LOG_GUILD_ID);
        const logChannel = await logGuild.channels.fetch(VOICE_LOG_CHANNEL_ID);

        if (!logChannel || !logChannel.isTextBased() || !logChannel.send) {
            console.warn("[VOICE GUARD] Log channel was not found or is not a text channel.");
            return;
        }

        await logChannel.send({ embeds: [embed] });
    } catch (error) {
        console.error("[VOICE GUARD] Failed to send protection log:", error);
    }
}

const ALLOWED_ROLE_ID = "1529144144096919623";

const KICK_ROLE_ID = "1529144169354891435";
const TIKTOK_ROLE_ID = "1529144170416177172";
const YOUTUBE_ROLE_ID = "1529144171087265997";

const SERVER_ONLINE = true;

const LOGO =
'https://cdn.discordapp.com/attachments/1469082883498184899/1576292333689774350/file_00000000d56882109603ce1529f02714.png?ex=6b0c6422&is=6b0b12a2&hm=fb4574e2620231196f4ed4e39ecc0c8a5664b584eb9357f9ef1563382eeb7d37&';

const commands = [
    new SlashCommandBuilder().setName("rate").setDescription("Create a star rating message"),
    new SlashCommandBuilder().setName("roles").setDescription("Send notification roles panel"),
    new SlashCommandBuilder().setName("ban").setDescription("Ban a member")
        .addUserOption(o => o.setName("user").setDescription("Member to ban").setRequired(true))
        .addStringOption(o => o.setName("reason").setDescription("Reason (optional)").setRequired(false)),
    new SlashCommandBuilder().setName("kick").setDescription("Kick a member")
        .addUserOption(o => o.setName("user").setDescription("Member to kick").setRequired(true))
        .addStringOption(o => o.setName("reason").setDescription("Reason (optional)").setRequired(false)),
    new SlashCommandBuilder().setName("timeout").setDescription("Timeout a member")
        .addUserOption(o => o.setName("user").setDescription("Member to timeout").setRequired(true))
        .addStringOption(o => o.setName("duration").setDescription("Duration: 10m, 2h, 1d (max 28d)").setRequired(true))
        .addStringOption(o => o.setName("reason").setDescription("Reason (optional)").setRequired(false)),
    new SlashCommandBuilder().setName("role").setDescription("Give or remove a role")
        .addSubcommand(sc => sc.setName("give").setDescription("Give a role to a member")
            .addUserOption(o => o.setName("user").setDescription("Member").setRequired(true))
            .addRoleOption(o => o.setName("role").setDescription("Role to give").setRequired(true)))
        .addSubcommand(sc => sc.setName("remove").setDescription("Remove a role from a member")
            .addUserOption(o => o.setName("user").setDescription("Member").setRequired(true))
            .addRoleOption(o => o.setName("role").setDescription("Role to remove").setRequired(true)))
].map(command => command.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

(async () => {
try {
await rest.put(
Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
{ body: commands }
);

console.log("Slash Commands Loaded.");
} catch (err) {
console.log(err);
}
})();

// ===========================
// Moderation commands
// ===========================
function parseTimeoutDuration(input) {
    const match = String(input).trim().toLowerCase().match(/^(\d+)(s|m|h|d)$/);
    if (!match) return null;
    const amount = Number(match[1]);
    const milliseconds = amount * ({ s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]]);
    if (!Number.isSafeInteger(milliseconds) || milliseconds < 1000 || milliseconds > 28 * 86400000) return null;
    return milliseconds;
}

function moderationSuccessEmbed(title, description, fields = []) {
    return new EmbedBuilder()
        .setColor("#8B0000")
        .setTitle(title)
        .setDescription(description)
        .addFields(fields)
        .setFooter({ text: "Elsisy Community • Moderation System" })
        .setTimestamp();
}

async function handleModerationCommand(interaction) {
    const command = interaction.commandName;
    const reason = interaction.options.getString("reason")?.trim() || "No reason provided";
    const actor = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    const hasPermission = actor && (
        (command === "ban" && actor.permissions.has(PermissionFlagsBits.BanMembers)) ||
        (command === "kick" && actor.permissions.has(PermissionFlagsBits.KickMembers)) ||
        (command === "timeout" && (actor.permissions.has(PermissionFlagsBits.KickMembers) || actor.permissions.has(PermissionFlagsBits.BanMembers) || actor.permissions.has(PermissionFlagsBits.ModerateMembers))) ||
        (command === "role" && actor.permissions.has(PermissionFlagsBits.ManageRoles))
    );
    if (!hasPermission) return interaction.reply({ content: "❌ مش معاك الصلاحية المطلوبة للأمر ده.", ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    try {
        const targetUser = interaction.options.getUser("user");
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        const botMember = interaction.guild.members.me;
        if (command === "ban") {
            if (targetUser.id === interaction.user.id) return interaction.editReply("❌ مينفعش تحظر نفسك.");
            if (target && (target.id === interaction.guild.ownerId || (!target.bannable) || (target.roles.highest.position >= actor.roles.highest.position && actor.id !== interaction.guild.ownerId))) return interaction.editReply("❌ لا يمكن حظر العضو بسبب ترتيب الرتب أو صلاحيات البوت.");
            await interaction.guild.members.ban(targetUser.id, { reason: reason.slice(0, 500) });
            return interaction.editReply({ embeds: [moderationSuccessEmbed("🔨 تم تنفيذ الحظر بنجاح", "تم حظر العضو بنجاح من السيرفر.", [
                { name: "العضو", value: "**" + targetUser.tag + "**", inline: true },
                { name: "بواسطة", value: "<@" + interaction.user.id + ">", inline: true },
                ...(reason !== "No reason provided" ? [{ name: "السبب", value: reason, inline: false }] : [])
            ])] });
        }
        if (!target) return interaction.editReply("❌ العضو مش موجود في السيرفر.");
        if (target.id === interaction.user.id && (command === "kick" || command === "timeout")) return interaction.editReply("❌ مينفعش تعمل الأمر ده على نفسك.");
        if (target.id === interaction.guild.ownerId) return interaction.editReply("❌ مينفعش تنفيذ الأمر على مالك السيرفر.");
        if (command !== "role") {
            if (target.roles.highest.position >= actor.roles.highest.position && actor.id !== interaction.guild.ownerId) return interaction.editReply("❌ مينفعش تنفذ الأمر على عضو رتبته مساوية أو أعلى من رتبتك.");
            if (target.roles.highest.position >= botMember.roles.highest.position) return interaction.editReply("❌ رتبة العضو أعلى من رتبة البوت أو مساوية لها.");
        }
        if (command === "kick") {
            if (!target.kickable) return interaction.editReply("❌ البوت مش قادر يطرد العضو ده.");
            await target.kick(reason.slice(0, 500));
            return interaction.editReply({ embeds: [moderationSuccessEmbed("👢 تم تنفيذ الطرد بنجاح", "تم طرد العضو بنجاح من السيرفر.", [
                { name: "العضو", value: "**" + targetUser.tag + "**", inline: true },
                { name: "بواسطة", value: "<@" + interaction.user.id + ">", inline: true },
                ...(reason !== "No reason provided" ? [{ name: "السبب", value: reason, inline: false }] : [])
            ])] });
        }
        if (command === "timeout") {
            const durationText = interaction.options.getString("duration");
            const duration = parseTimeoutDuration(durationText);
            if (!duration) return interaction.editReply("❌ المدة غير صحيحة. استخدم `10m` أو `2h` أو `1d`، والحد الأقصى 28 يوم.");
            if (!target.moderatable) return interaction.editReply("❌ البوت مش قادر يعمل Timeout للعضو ده.");
            await target.timeout(duration, reason.slice(0, 500));
            return interaction.editReply({ embeds: [moderationSuccessEmbed("⏳ تم تنفيذ الـ Timeout بنجاح", "تم تقييد العضو من التفاعل مؤقتًا.", [
                { name: "العضو", value: "**" + targetUser.tag + "**", inline: true },
                { name: "المدة", value: "**" + durationText + "**", inline: true },
                { name: "بواسطة", value: "<@" + interaction.user.id + ">", inline: true },
                ...(reason !== "No reason provided" ? [{ name: "السبب", value: reason, inline: false }] : [])
            ])] });
        }
        if (command === "role") {
            const action = interaction.options.getSubcommand();
            const role = interaction.options.getRole("role");
            if (role.managed || role.id === interaction.guild.id) return interaction.editReply("❌ لا يمكن إدارة الرتبة دي.");
            if (role.position >= botMember.roles.highest.position) return interaction.editReply("❌ رتبة البوت لازم تكون أعلى من الرتبة المطلوبة.");
            if (role.position >= actor.roles.highest.position && actor.id !== interaction.guild.ownerId) return interaction.editReply("❌ مينفعش تدي أو تشيل رتبة أعلى من أعلى رتبة معاك أو مساوية ليها.");
            if (action === "give") {
                if (target.roles.cache.has(role.id)) return interaction.editReply({ embeds: [moderationSuccessEmbed("ℹ️ العضو معاه الرتبة بالفعل", "العضو <@" + targetUser.id + "> معاه رتبة **" + role.name + "** بالفعل.")] });
                await target.roles.add(role, "Role given by " + interaction.user.tag);
                return interaction.editReply({ embeds: [moderationSuccessEmbed("✅ تم إعطاء الرتبة بنجاح", "تم إعطاء رتبة **" + role.name + "** للعضو <@" + targetUser.id + ">.")] });
            }
            if (!target.roles.cache.has(role.id)) return interaction.editReply({ embeds: [moderationSuccessEmbed("ℹ️ العضو مش معاه الرتبة", "العضو <@" + targetUser.id + "> مش معاه رتبة **" + role.name + "** من الأساس.")] });
            await target.roles.remove(role, "Role removed by " + interaction.user.tag);
            return interaction.editReply({ embeds: [moderationSuccessEmbed("🗑️ تم إزالة الرتبة بنجاح", "تم إزالة رتبة **" + role.name + "** من العضو <@" + targetUser.id + ">.")] });
        }
    } catch (error) {
        console.error("[MODERATION] Command failed:", error);
        return interaction.editReply("❌ حصل خطأ أثناء تنفيذ الأمر. اتأكد من صلاحيات البوت وترتيب الرتب.");
    }
}


/* ===== JAIL SYSTEM ===== */
const fs = require("node:fs/promises");
const path = require("node:path");
const JAIL_GUILD_ID=process.env.JAIL_GUILD_ID, JAIL_ALLOWED_ROLE_ID=process.env.JAIL_ALLOWED_ROLE_ID;
const JAIL_ROLE_ID=process.env.JAIL_ROLE_ID, JAIL_CHANNEL_ID=process.env.JAIL_CHANNEL_ID;
const JAIL_PROTECTED_ROLE_ID="1581394515305177099";
const MINISTER_ROLE_ID="1581362947568042096", DEPUTY_MINISTER_ROLE_ID="1581366634604527740";
const JAIL_LOG_GUILD_ID=process.env.JAIL_LOG_GUILD_ID, JAIL_LOG_CHANNEL_ID=process.env.JAIL_LOG_CHANNEL_ID;
const JAIL_FILE=path.join(__dirname,"jail-data.json");
let jailData={}, jailLoaded=false, jailTimer=null;

async function saveJail(){const tmp=JAIL_FILE+".tmp";await fs.writeFile(tmp,JSON.stringify(jailData,null,2));await fs.rename(tmp,JAIL_FILE);}
async function loadJail(){try{jailData=JSON.parse(await fs.readFile(JAIL_FILE,"utf8"));if(!jailData||Array.isArray(jailData)||typeof jailData!=="object")jailData={};}catch(e){if(e.code!=="ENOENT")console.error("[JAIL] load:",e);jailData={};}jailLoaded=true;console.log("[JAIL] Loaded "+Object.keys(jailData).length+" records.");}
function parseJailTime(tokens){
 const clean=s=>String(s).toLowerCase()
  .replace(/[ًٌٍَُِّْـ]/g,"")
  .replace(/[أإآ]/g,"ا")
  .replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d));
 if(!tokens.length)return null;
 const units={
  ms:1,msec:1,msecs:1,millisecond:1,milliseconds:1,
  s:1000,sec:1000,secs:1000,second:1000,seconds:1000,
  m:60000,min:60000,mins:60000,minute:60000,minutes:60000,
  h:3600000,hr:3600000,hrs:3600000,hour:3600000,hours:3600000,
  d:86400000,day:86400000,days:86400000,
  w:604800000,wk:604800000,wks:604800000,week:604800000,weeks:604800000,
  mo:2592000000,mon:2592000000,month:2592000000,months:2592000000,
  y:31536000000,yr:31536000000,yrs:31536000000,year:31536000000,years:31536000000,
  ملي:1,مللي:1,ملليثانية:1,
  ثانية:1000,ثانيه:1000,ثواني:1000,ثانيةً:1000,
  دقيقة:60000,دقيقه:60000,دقائق:60000,دقايق:60000,
  ساعة:3600000,ساعه:3600000,ساعات:3600000,
  يوم:86400000,ايام:86400000,يومين:86400000*2,يومان:86400000*2,
  اسبوع:604800000,اسابيع:604800000,اسبوعين:604800000*2,
  شهر:2592000000,شهرين:2592000000*2,شهور:2592000000,اشهر:2592000000,
  سنة:31536000000,سنه:31536000000,سنين:31536000000,سنوات:31536000000,
  سنتين:31536000000*2,عام:31536000000,اعوام:31536000000,عامين:31536000000*2
 };
 const words={
  ثانية:1000,ثانيه:1000,ثانيتين:2000,ثلاث_ثواني:3000,
  دقيقة:60000,دقيقه:60000,دقيقتين:120000,
  ساعة:3600000,ساعه:3600000,ساعتين:7200000,
  يومين:172800000,يومان:172800000,
  اسبوعين:1209600000,
  شهرين:5184000000,
  سنتين:63072000000,عامين:63072000000
 };
 const parts=tokens.map(clean);
 let total=0,used=0,i=0;
 while(i<parts.length){
  const token=parts[i];
  if(words[token]){total+=words[token];used++;i++;continue;}
  if(units[token]!==undefined){total+=units[token];used++;i++;continue;}
  let match=token.match(/^(\d+(?:\.\d+)?)([a-z]+)$/);
  if(match&&units[match[2]]!==undefined){
   total+=Number(match[1])*units[match[2]];used++;i++;continue;
  }
  if(/^\d+(?:\.\d+)?$/.test(token)&&parts[i+1]&&units[parts[i+1]]!==undefined){
   total+=Number(token)*units[parts[i+1]];used+=2;i+=2;continue;
  }
  // Arabic number + unit separated by a space, e.g. "2 سنة".
  if(/^\d+(?:\.\d+)?$/.test(token)&&parts[i+1]&&units[parts[i+1]]!==undefined){
   total+=Number(token)*units[parts[i+1]];used+=2;i+=2;continue;
  }
  break;
 }
 if(!used||!Number.isSafeInteger(Math.round(total))||total<=0||total>315360000000)return null;
 return {ms:Math.round(total),n:used};
}
function jailDuration(ms){let x=ms,out=[];for(const [n,v] of [["يوم",86400000],["ساعة",3600000],["دقيقة",60000],["ثانية",1000]]){let q=Math.floor(x/v);if(q){out.push(q+" "+n);x%=v;}if(out.length===2)break;}return out.join(" و ")||"أقل من ثانية";}
function jailEmbed(title,color="#8B0000"){return new EmbedBuilder().setColor(color).setTitle(title).setFooter({text:"Elsisy Community • Jail System"}).setTimestamp();}
async function jailLog(embed){try{const g=await client.guilds.fetch(JAIL_LOG_GUILD_ID),ch=await g.channels.fetch(JAIL_LOG_CHANNEL_ID);if(!ch?.isTextBased()||!ch.send)throw Error("Invalid log channel");await ch.send({embeds:[embed]});}catch(e){console.error("[JAIL] log:",e);}}
function parseJailArgs(text,isJail){const m=text.match(/<@!?(\d+)>/);if(!m)return null;const t=text.slice(m.index+m[0].length).trim().split(/\s+/).filter(Boolean);const d=isJail?parseJailTime(t):null;return {id:m[1],ms:d?.ms||null,reason:(d?t.slice(d.n):t).join(" ").trim()||"بدون سبب"};}
async function doJail(message){
 if(message.author.bot||!message.guild)return;
 const text=String(message.content||"").trim();
 const isJail=/^\.(?:سجن|حبس)(?:\s|$)/.test(text),isFree=/^\.(?:افراج|فك(?:\s+(?:سجن|حبس))?)(?:\s|$)/.test(text)&&!/^\.(?:فك|افراج)\s+(?:الجميع|الكل)\s*$/.test(text),isList=/^\.(?:مساجين|المساجين)\s*$/.test(text),isFreeAll=/^\.(?:فك\s+(?:الجميع|الكل)|افراج\s+(?:الجميع|الكل))\s*$/.test(text);
 if(!isJail&&!isFree&&!isList&&!isFreeAll)return;
 console.log("[JAIL] Command received:",{command:isJail?".سجن":isFree?".فك سجن":isFreeAll?".فك الجميع":".المساجين",guildId:message.guild.id,configuredGuildId:JAIL_GUILD_ID,authorId:message.author.id});
 if(!JAIL_GUILD_ID||!JAIL_ALLOWED_ROLE_ID||!JAIL_ROLE_ID||!JAIL_CHANNEL_ID){
  console.error("[JAIL] Missing required environment variables.");
  await message.reply("❌ إعدادات نظام السجن ناقصة في Environment Variables. راجع JAIL_GUILD_ID وJAIL_ALLOWED_ROLE_ID وJAIL_ROLE_ID وJAIL_CHANNEL_ID.");
  return;
 }
 if(message.guild.id!==JAIL_GUILD_ID){await message.reply("❌ أوامر السجن متاحة في السيرفر الأساسي فقط.");return;}
 if(!message.member?.roles.cache.has(JAIL_ALLOWED_ROLE_ID)){await message.reply("❌ مش معاك صلاحية استخدام أوامر السجن.");return;}
 if(!jailLoaded)await loadJail();
 const guild=await client.guilds.fetch(JAIL_GUILD_ID);
 if(isFreeAll){
  const prisoners=Object.entries(jailData).filter(([id,rec])=>rec && (rec.guildId===guild.id || !rec.guildId));
  if(!prisoners.length){
   await message.reply({embeds:[jailEmbed("🔓 لا يوجد مساجين","#2ECC71").setDescription("مفيش أي أعضاء مسجونين حاليًا.")]});
   return;
  }
  const bot=await guild.members.fetchMe();
  const jailRole=await guild.roles.fetch(JAIL_ROLE_ID).catch(()=>null);
  if(!jailRole || !bot.permissions.has(PermissionFlagsBits.ManageRoles) || jailRole.position>=bot.roles.highest.position){
   await message.reply("❌ راجع صلاحية Manage Roles وترتيب رتبة السجن تحت رتبة البوت.");
   return;
  }
  let released=0,failed=0;
  for(const [id,rec] of prisoners){
   try{
    const member=await guild.members.fetch(id).catch(()=>null);
    if(!member){failed++;continue;}
    if(member.roles.cache.has(JAIL_ROLE_ID))await member.roles.remove(jailRole,"Released by .فك الجميع - "+message.author.tag);
    const available=(rec.roles||[]).filter(roleId=>{
     const r=guild.roles.cache.get(roleId);
     return r&&!r.managed&&r.position<bot.roles.highest.position;
    }).sort((a,b)=>guild.roles.cache.get(b).position-guild.roles.cache.get(a).position);
    if(available.length)await member.roles.add(available,"Restore roles after .فك الجميع");
    const skipped=(rec.roles||[]).filter(roleId=>!available.includes(roleId));
    delete jailData[id];
    await saveJail();
    released++;
    const roleNames=available.map(roleId=>guild.roles.cache.get(roleId)).filter(Boolean)
     .sort((a,b)=>b.position-a.position).map(r=>"• **"+r.name.replace(/\*/g,"\\*")+"**");
    const roleText=roleNames.length?roleNames.join("\n"):"لا توجد رتب قابلة للإرجاع";
    const log=jailEmbed("🔓 فك سجن جماعي","#2ECC71").setThumbnail(member.user.displayAvatarURL()).addFields(
     {name:"العضو",value:"<@"+id+"> ("+id+")",inline:true},
     {name:"بواسطة",value:"<@"+message.author.id+"> ("+message.author.tag+")",inline:true},
     {name:"الرولات المرجعة ("+roleNames.length+")",value:roleText.slice(0,1024)}
    );
    if(skipped.length)log.addFields({name:"رولات لم يتم إرجاعها",value:skipped.map(roleId=>"• "+(guild.roles.cache.get(roleId)?.name||"رتبة غير متاحة")).join("\n").slice(0,1024)});
    await jailLog(log);
   }catch(error){
    failed++;
    console.error("[JAIL] bulk unjail failed for "+id+":",error);
   }
  }
  const summary=jailEmbed("🔓 تم فك السجن عن الجميع","#2ECC71")
   .setDescription("تم فك السجن عن **"+released+"** عضو بنجاح."+(failed?"\nتعذر فك السجن عن **"+failed+"** عضو.":""));
  await message.reply({embeds:[summary]});
  return;
 }
 if(isList){
  const jailRole=await guild.roles.fetch(JAIL_ROLE_ID).catch(()=>null);
  if(!jailRole){await message.reply("❌ رتبة السجن غير موجودة. راجع JAIL_ROLE_ID.");return;}
  // Use persisted jail records; avoid opcode 8 (Request Guild Members) and its rate limit.
  const prisoners=Object.entries(jailData)
   .filter(([id,rec])=>rec && (rec.guildId===guild.id || !rec.guildId))
   .sort((a,b)=>(Number(a[1].at)||Number.MAX_SAFE_INTEGER)-(Number(b[1].at)||Number.MAX_SAFE_INTEGER));
  const entries=prisoners.map(([id,rec],i)=>{
   const duration=rec.until?("المدة: "+jailDuration(Math.max(0,rec.until-Date.now()))):"مدة غير محددة";
   return "**"+(i+1)+".** <@"+id+"> — "+duration;
  });
  if(!entries.length){
   await message.reply({embeds:[jailEmbed("📋 قائمة المساجين").setDescription("مفيش أي أعضاء مسجونين حاليًا.").setColor("#2ECC71")]});
   return;
  }
  const pages=[];
  for(let i=0;i<entries.length;i+=30){
   const pageEntries=entries.slice(i,i+30);
   pages.push(jailEmbed("📋 قائمة المساجين").setDescription(pageEntries.join("\n").slice(0,4000)).setFooter({text:"Elsisy Community • Jail System | "+(i+1)+"-"+Math.min(i+30,entries.length)+" من "+entries.length}));
  }
  for(let i=0;i<pages.length;i+=10)await message.channel.send({embeds:pages.slice(i,i+10)});
  return;
 }
 const args=parseJailArgs(text,isJail);if(!args){await message.reply("❌ استخدم .سجن @العضو [المدة] [السبب] أو .فك سجن @العضو");return;}
 const member=await guild.members.fetch(args.id).catch(()=>null);
 if(!member){await message.reply("❌ العضو مش موجود في السيرفر الأساسي.");return;}
 if(member.id===client.user.id||member.id===guild.ownerId){await message.reply("❌ مينفعش تسجن البوت أو مالك السيرفر.");return;}
 if(isJail&&member.roles.cache.has(MINISTER_ROLE_ID)){
  const protection=jailEmbed("وزير الداخلية").setDescription("<:__:1581395835680464906> عايز تحبس وزير الداخلية ؟");
  await message.reply({embeds:[protection]});
  const ministers=guild.members.cache.filter(m=>m.roles.cache.has(MINISTER_ROLE_ID));
  for(const minister of ministers.values()){
   await minister.send({embeds:[jailEmbed("محاولة حبس وزير الداخلية","#8B0000").setDescription("الشخص <@"+message.author.id+"> ("+message.author.tag+") حاول يحبسك.").setThumbnail(message.author.displayAvatarURL({dynamic:true,size:256})).addFields({name:"الشخص المستهدف",value:member.user.tag+" ("+member.id+")",inline:false})]}).catch(e=>console.error("[JAIL] minister DM failed:",minister.id,e.message));
  }
  return;
 }
 if(isJail&&member.roles.cache.has(DEPUTY_MINISTER_ROLE_ID)){
  const protection=jailEmbed("نائب وزير الداخلية").setDescription("<:__:1581395835680464906> عايز تحبس نائب وزير الداخلية ؟");
  await message.reply({embeds:[protection]});
  await member.send({embeds:[jailEmbed("محاولة حبس نائب وزير الداخلية","#8B0000").setDescription("الشخص <@"+message.author.id+"> ("+message.author.tag+") حاول يحبسك.").setThumbnail(message.author.displayAvatarURL({dynamic:true,size:256}))]}).catch(e=>console.error("[JAIL] deputy minister DM failed:",member.id,e.message));
  return;
 }
 if(isJail&&member.roles.cache.has(JAIL_PROTECTED_ROLE_ID)){const protection=jailEmbed("حماية وزير الداخلية").setDescription("<:__:1581395835680464906> هذا الشخص تحت حماية وزير الداخلية.");await message.reply({embeds:[protection]});return;}
 const bot=await guild.members.fetchMe(),role=await guild.roles.fetch(JAIL_ROLE_ID).catch(()=>null);
 if(!bot.permissions.has(PermissionFlagsBits.ManageRoles)||!role||role.managed||role.id===guild.id||role.position>=bot.roles.highest.position){await message.reply("❌ راجع صلاحية Manage Roles وترتيب رتبة السجن تحت رتبة البوت.");return;}
 const roleList=(ids)=>ids.map(id=>guild.roles.cache.get(id)).filter(Boolean).sort((x,y)=>y.position-x.position).map(r=>"• **"+r.name+"** (ID: "+r.id+")");
 const splitRoleList=(items)=>{if(!items.length)return ["لا توجد رتب"];const chunks=[];let current="";for(const item of items){const next=current?current+"\n"+item:item;if(next.length>1000){if(current)chunks.push(current);current=item;}else current=next;}if(current)chunks.push(current);return chunks;};
 if(isJail){
  if(jailData[member.id]||member.roles.cache.has(JAIL_ROLE_ID)){await message.reply("ℹ️ العضو مسجون بالفعل.");return;}
  const roles=member.roles.cache.filter(r=>r.id!==guild.id&&!r.managed),blocked=roles.find(r=>r.position>=bot.roles.highest.position);
  if(blocked){await message.reply("❌ لازم رتبة البوت تكون أعلى من كل رتب العضو، ومنها "+blocked.name+".");return;}
  const orderedRoles=[...roles.values()].sort((x,y)=>y.position-x.position);
  const roleIds=orderedRoles.map(r=>r.id),until=args.ms?Date.now()+args.ms:null;
  jailData[member.id]={guildId:guild.id,roles:roleIds,reason:args.reason,by:message.author.id,at:Date.now(),until};
  await saveJail();
  try{if(roleIds.length)await member.roles.remove(roleIds,"Jailed by "+message.author.tag);await member.roles.add(role,"Jailed by "+message.author.tag);}
  catch(e){console.error("[JAIL] role change:",e);const fresh=await guild.members.fetch(member.id).catch(()=>null);if(fresh){await fresh.roles.remove(role).catch(()=>{});if(roleIds.length)await fresh.roles.add(roleIds).catch(()=>{});}delete jailData[member.id];await saveJail();await message.reply("❌ فشل تطبيق السجن. راجع ترتيب الرتب وصلاحيات البوت.");return;}
  const duration=until?jailDuration(args.ms):"غير محددة";
  const confirmation=jailEmbed("🔒 تم سجن العضو").setDescription("تم سجن <@"+member.id+"> بنجاح.");
  await message.reply({embeds:[confirmation]});

  // Welcome the newly jailed member in the configured jail channel.
  try {
   const jailChannel=await guild.channels.fetch(JAIL_CHANNEL_ID);
   if(!jailChannel?.isTextBased()||!jailChannel.send)throw Error("Invalid jail channel");
   const welcomeMessages=[
    "ربنا يفك ضيقتك يا أخويا 😂",
    "شد حيلك يا بطل، كام يوم وتعدي 😂",
    "نورت الحبس يا غالي، إقامة قصيرة إن شاء الله 😂",
    "متقلقش، كلها فترة وتعدي يا صاحبي 😂",
    "ربنا يعدّي الأيام دي على خير 😂",
    "إقامة سعيدة يا نجم، بس متتعودش 😂"
   ];
   const welcomeMessage=welcomeMessages[Math.floor(Math.random()*welcomeMessages.length)];
   const welcomeEmbed=jailEmbed("⛓️ نورت السجن").setDescription(welcomeMessage).setThumbnail(member.user.displayAvatarURL());
   await jailChannel.send({content:"<@"+member.id+">",embeds:[welcomeEmbed],allowedMentions:{users:[member.id]}});
  } catch(welcomeError) {
   console.error("[JAIL] Could not send jail welcome message:",welcomeError);
  }

  const log=jailEmbed("🔒 تم سجن عضو").setThumbnail(member.user.displayAvatarURL()).addFields(
   {name:"العضو",value:"<@"+member.id+"> ("+member.id+")",inline:true},
   {name:"بواسطة",value:"<@"+message.author.id+"> ("+message.author.tag+")",inline:true},
   {name:"المدة",value:duration+(until?"\nينتهي <t:"+Math.floor(until/1000)+":F>":"")},
   {name:"السبب",value:args.reason.slice(0,1024)});
  const roleChunks=splitRoleList(roleList(roleIds));
  roleChunks.forEach((chunk,i)=>log.addFields({name:i===0?"الرولات المسحوبة ("+roleIds.length+")":"تكملة الرولات",value:chunk}));
  await jailLog(log);return;
 }
 const rec=jailData[member.id];if(!rec&&!member.roles.cache.has(JAIL_ROLE_ID)){await message.reply("ℹ️ العضو مش مسجون من الأساس.");return;}
 try{
  if(member.roles.cache.has(JAIL_ROLE_ID))await member.roles.remove(role,"Unjailed by "+message.author.tag);
  const available=(rec?.roles||[]).filter(id=>{const r=guild.roles.cache.get(id);return r&&!r.managed&&r.position<bot.roles.highest.position;}).sort((x,y)=>guild.roles.cache.get(y).position-guild.roles.cache.get(x).position);
  const skipped=(rec?.roles||[]).filter(id=>!available.includes(id));
  if(available.length)await member.roles.add(available,"Restore roles after jail");
  delete jailData[member.id];await saveJail();
  const confirmation=jailEmbed("🔓 تم فك السجن","#2ECC71").setDescription("تم فك السجن عن <@"+member.id+"> بنجاح.");
  await message.reply({embeds:[confirmation]});
  const log=jailEmbed("🔓 تم فك سجن عضو","#2ECC71").setThumbnail(member.user.displayAvatarURL()).addFields(
   {name:"العضو",value:"<@"+member.id+"> ("+member.id+")",inline:true},
   {name:"بواسطة",value:"<@"+message.author.id+"> ("+message.author.tag+")",inline:true});
  const returnedChunks=splitRoleList(roleList(available));
  returnedChunks.forEach((chunk,i)=>log.addFields({name:i===0?"الرولات المرجعة ("+available.length+")":"تكملة الرولات المرجعة",value:chunk}));
  if(skipped.length){const skippedChunks=splitRoleList(skipped.map(id=>"• ID: "+id+" (الرتبة لم تعد متاحة أو لا يمكن إرجاعها)"));skippedChunks.forEach((chunk,i)=>log.addFields({name:i===0?"رولات لم يتم إرجاعها":"تكملة الرولات غير المرجعة",value:chunk}));}
  await jailLog(log);
 }catch(e){console.error("[JAIL] unjail:",e);await message.reply("❌ حصل خطأ أثناء فك السجن. راجع صلاحيات البوت وترتيب الرتب.");}
}
async function expireJails(){
 if(!jailLoaded)return;
 for(const [id,rec] of Object.entries(jailData)){
  if(!rec.until||rec.until>Date.now())continue;
  try{
   const g=await client.guilds.fetch(rec.guildId||JAIL_GUILD_ID),m=await g.members.fetch(id).catch(()=>null),bot=await g.members.fetchMe(),jr=await g.roles.fetch(JAIL_ROLE_ID).catch(()=>null);
   if(m&&jr&&m.roles.cache.has(JAIL_ROLE_ID)){
    await m.roles.remove(jr,"Jail duration expired");
    const roles=(rec.roles||[]).filter(x=>{const r=g.roles.cache.get(x);return r&&!r.managed&&r.position<bot.roles.highest.position;});
    if(roles.length)await m.roles.add(roles,"Restore roles after jail expired");
    const restoredRoleNames = roles
     .map(roleId => g.roles.cache.get(roleId))
     .filter(Boolean)
     .sort((a,b) => b.position-a.position)
     .map(role => "• **"+role.name.replace(/\\*/g,"\\\\*")+"**");
    const roleText = restoredRoleNames.length ? restoredRoleNames.join("\\n") : "لا توجد رتب قابلة للإرجاع";
    const e=jailEmbed("انتهت مدة السجن 🔓","#2ECC71")
     .setDescription("انتهت مدة سجن العضو وتم فك السجن تلقائيًا.")
     .addFields(
      {name:"العضو",value:"<@"+id+">",inline:true},
      {name:"الرتب المرجعة ("+restoredRoleNames.length+")",value:roleText.slice(0,1024)}
     );
    // Expiry notifications are sent ONLY to the configured log server/channel.
    await jailLog(e);
   }
   delete jailData[id];await saveJail();
  }catch(e){console.error("[JAIL] expiry:",id,e);}
 }
}
client.on("messageCreate",async message=>{
 try{await doJail(message);}
 catch(e){
  console.error("[JAIL] command failed:",e);
  if(!message.author.bot)await message.reply("❌ حصل خطأ أثناء تنفيذ أمر السجن: "+String(e.message||e).slice(0,300)).catch(()=>{});
 }
});
client.once("ready",async()=>{await loadJail();await expireJails();if(!jailTimer)jailTimer=setInterval(expireJails,15000);});
/* ===== END JAIL SYSTEM ===== */

client.on("interactionCreate", async interaction => {
    if (!interaction.isModalSubmit()) return;

    if (interaction.customId === "rate_setup_modal") {
        const message = interaction.fields.getTextInputValue("rate_message").trim();
        if (!message) {
            return interaction.reply({ content: "❌ لازم تكتب الرسالة الأول.", ephemeral: true });
        }

        const embed = new EmbedBuilder()
            .setColor("#8B0000")
            .setDescription(message)
            .setFooter({ text: "Elsisy Community • Rating" })
            .setTimestamp();

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("rate_vote_1").setLabel("⭐").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("rate_vote_2").setLabel("⭐⭐").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("rate_vote_3").setLabel("⭐⭐⭐").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("rate_vote_4").setLabel("⭐⭐⭐⭐").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("rate_vote_5").setLabel("⭐⭐⭐⭐⭐").setStyle(ButtonStyle.Secondary)
        );

        await interaction.reply({ content: "✅ تم إنشاء رسالة التقييم.", ephemeral: true });
        await interaction.channel.send({ embeds: [embed], components: [row] });
        return;
    }

    const match = interaction.customId.match(/^rate_reason_([1-5])_(\d+)$/);
    if (!match) return;

    const stars = Number(match[1]);
    const ratingMessageId = match[2];
    const reason = interaction.fields.getTextInputValue("rate_reason").trim();
    if (!reason) {
        return interaction.reply({ content: "❌ لازم تكتب سبب التقييم.", ephemeral: true });
    }

    try {
        const recipient = await client.users.fetch("1229173247157997721");
        const sourceEmbed = interaction.message?.embeds?.[0];
        const ratingEmbed = new EmbedBuilder()
            .setColor("#8B0000")
            .setTitle("⭐ تقييم جديد")
            .setDescription(sourceEmbed?.description || "تم استلام تقييم جديد.")
            .addFields(
                { name: "التقييم", value: "⭐".repeat(stars) + " (" + stars + "/5)", inline: false },
                { name: "سبب التقييم", value: reason.slice(0, 1024), inline: false },
                { name: "صاحب التقييم", value: "<@" + interaction.user.id + ">\n" + interaction.user.tag, inline: false },
                { name: "رسالة التقييم", value: "\x60" + ratingMessageId + "\x60", inline: false }
            )
            .setThumbnail(interaction.user.displayAvatarURL())
            .setFooter({ text: "Elsisy Community • Rating System" })
            .setTimestamp();

        await recipient.send({ embeds: [ratingEmbed] });
        return interaction.reply({ content: "✅ تم إرسال تقييمك بنجاح، شكرًا ليك!", ephemeral: true });
    } catch (error) {
        console.error("[RATE] Failed to deliver rating DM:", error);
        return interaction.reply({ content: "❌ مقدرناش نبعت التقييم. ممكن تكون الرسائل الخاصة مقفولة عند المستلم.", ephemeral: true });
    }
});

//==============================

client.once("ready", () => {
console.log(`${client.user.tag} Ready`);
});

//==============================

client.on("interactionCreate", async interaction => {

if (interaction.isChatInputCommand()) {

if (interaction.commandName === "rate") {
    const modal = new ModalBuilder()
        .setCustomId("rate_setup_modal")
        .setTitle("إعداد رسالة التقييم");

    const messageInput = new TextInputBuilder()
        .setCustomId("rate_message")
        .setLabel("الرسالة اللي هتظهر في الإمبيد")
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder("اكتب رسالة التقييم هنا...")
        .setRequired(true)
        .setMaxLength(3500);

    modal.addComponents(new ActionRowBuilder().addComponents(messageInput));
    return interaction.showModal(modal);
}

if (["ban", "kick", "timeout", "role"].includes(interaction.commandName)) {
    try {
        await handleModerationCommand(interaction);
    } catch (e) {
        console.error('[Interaction]', e && e.message ? e.message : e);
    }
    return;
}

if (interaction.commandName !== "roles") return;

if (!interaction.member.roles.cache.has(ALLOWED_ROLE_ID))
return interaction.reply({
content: "❌ ليس لديك صلاحية.",
ephemeral: true
});

const embed = new EmbedBuilder()

.setColor("#8B0000")

.setTitle("🔔 Notification Roles")

.setDescription(`**
اختر الإشعارات التي تريد استلامها.

اضغط مرة لإضافة الرول
اضغط مرة أخرى لإزالة الرول

اختر الإشعارات التي تريد استلامها بالضغط على الزر المناسب.

<:Kick:1529200674783629433> **لـ مـتـابـعـة اشـعـارات بـثـوث Kick اضغط على زر Kick**

<:TikTok:1529200599298740295> **لـ مـتـابـعـة اشـعـارات الـ TikTok اضغط على زر TikTok**

<:YouTube:1529200742441811998> **لـ مـتـابـعـة اشـعـارات الـ YouTube اضغط على زر YouTube**

**`);



const row = new ActionRowBuilder()

.addComponents(

new ButtonBuilder()


.setCustomId("kick")

.setLabel("Kick")

.setEmoji("<:Kick:1521307199056379934>")

.setStyle(ButtonStyle.Success),

new ButtonBuilder()

.setCustomId("tiktok")

.setLabel("TikTok")

.setEmoji("<:TikTok:1521307515168624720>")

.setStyle(ButtonStyle.Secondary),

new ButtonBuilder()

.setCustomId("youtube")

.setLabel("YouTube")

.setEmoji("<:YouTube:1529200742441811998>")

.setStyle(ButtonStyle.Danger)

);

return interaction.reply({
embeds: [embed],
components: [row]
});

}

//==============================
// Buttons
//==============================

if (interaction.isButton()) {

const rateButtonMatch = interaction.customId.match(/^rate_vote_([1-5])$/);
if (rateButtonMatch) {
    const stars = Number(rateButtonMatch[1]);
    const modal = new ModalBuilder()
        .setCustomId("rate_reason_" + stars + "_" + interaction.message.id)
        .setTitle("سبب التقييم");

    const reasonInput = new TextInputBuilder()
        .setCustomId("rate_reason")
        .setLabel("اكتب سبب اختيارك للتقييم")
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder("اكتب رأيك أو سبب التقييم...")
        .setRequired(true)
        .setMaxLength(1500);

    modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
    return interaction.showModal(modal);
}

let roleId;

if (interaction.customId === "kick")
roleId = KICK_ROLE_ID;

if (interaction.customId === "tiktok")
roleId = TIKTOK_ROLE_ID;

if (interaction.customId === "youtube")
roleId = YOUTUBE_ROLE_ID;

if (!roleId) return;

const member = interaction.member;

if (member.roles.cache.has(roleId)) {

await member.roles.remove(roleId);

return interaction.reply({
content: "❌ تم إزالة الرول.",
ephemeral: true
});

} else {

await member.roles.add(roleId);

return interaction.reply({
content: "✅ تم إعطاؤك الرول.",
ephemeral: true
});

}

}

});

// ===========================
// دخول عضو جديد
// ===========================

// ===========================
// حماية روم الفويس
// ===========================

// Prevent the allowlist check from interrupting a member while the bot restores them.
const voiceRestoreInProgress = new Set();
const voiceMoveAuditCounts = new Map();
// Serialize rapid voice-move events so grouped Audit Log count changes are
// consumed one event at a time instead of attributing one move to many users.
let voiceMoveQueue = Promise.resolve();

// Cache the current MemberMove counts on startup so old actions are never treated
// as new moves after a bot restart.
client.once("ready", async () => {
    try {
        const guild = await client.guilds.fetch(GUILD_ID);
        const logs = await guild.fetchAuditLogs({ type: 26, limit: 100 });

        for (const entry of logs.entries.values()) {
            const count = Number(entry.extra?.count || 0);
            voiceMoveAuditCounts.set(entry.id, count);
        }

        console.log("[VOICE GUARD] Initialized MemberMove audit counters.");
    } catch (error) {
        console.error("[VOICE GUARD] Could not initialize MemberMove audit counters:", error);
    }
});

client.on("voiceStateUpdate", async (oldState, newState) => {
    const member = newState.member || oldState.member;
    if (!member) return;

    // Allowlist applies only when entering the protected room.
    if (newState.channelId === VOICE_CHANNEL_ID) {
        if (voiceRestoreInProgress.has(member.id)) return;
        if (member.id === VOICE_MOVE_EXEMPT_USER_ID) return;
        if (VOICE_ALLOWED_ROLE_ID && member.roles.cache.has(VOICE_ALLOWED_ROLE_ID)) return;

        try {
            await member.voice.disconnect("You are not allowed in this voice channel.");
            console.log("[VOICE GUARD] Disconnected unauthorized user " + member.user.tag + " (" + member.id + ").");

            // Send a private warning to the member who tried to enter.
            const accessWarningEmbed = new EmbedBuilder()
                .setColor("#8B0000")
                .setTitle("🚫 تنبيه: هذا الروم محمي")
                .setDescription(
                    "حاولت الدخول إلى روم صوتي محمي ولا تملك صلاحية الوصول إليه.\n\n" +
                    "🔒 **من فضلك لا تحاول الدخول إلى هذا الروم مرة أخرى بدون الحصول على الصلاحية المطلوبة.**"
                )
                .addFields(
                    { name: "الروم المحمي", value: "<#" + VOICE_CHANNEL_ID + ">", inline: false },
                    { name: "الحالة", value: "تم إخراجك تلقائيًا لعدم امتلاك صلاحية الدخول.", inline: false }
                )
                .setFooter({ text: "Elsisy Community • Voice Protection" })
                .setTimestamp();

            try {
                await member.send({ embeds: [accessWarningEmbed] });
                console.log("[VOICE GUARD] Sent unauthorized-entry DM to " + member.id + ".");
            } catch (dmError) {
                console.warn("[VOICE GUARD] Could not DM unauthorized user " + member.id + ":", dmError.message);
            }

            const unauthorizedLog = new EmbedBuilder()
                .setColor("#8B0000")
                .setTitle("🚫 محاولة دخول غير مصرح بها")
                .setDescription("تم رصد محاولة دخول إلى الروم المحمي بدون صلاحية.")
                .addFields(
                    { name: "العضو", value: "<@" + member.id + ">\n" + member.user.tag, inline: true },
                    { name: "User ID", value: "`" + member.id + "`", inline: true },
                    { name: "الروم", value: "<#" + VOICE_CHANNEL_ID + ">", inline: false },
                    { name: "الإجراء", value: "تم فصل العضو تلقائيًا.", inline: false }
                )
                .setThumbnail(member.user.displayAvatarURL())
                .setTimestamp();
            await sendVoiceProtectionLog(unauthorizedLog);
        } catch (err) {
            console.error("[VOICE GUARD] Failed to disconnect unauthorized user " + member.id + ":", err);
        }
        return;
    }

    // Only consider moving from the protected room to another voice room.
    if (oldState.channelId !== VOICE_CHANNEL_ID || !newState.channelId) return;
    if (voiceRestoreInProgress.has(member.id)) return;

    const processMove = async () => {
    // Ignore stale events if the member has already moved again or was restored.
    if (member.voice.channelId !== newState.channelId) return;
    if (voiceRestoreInProgress.has(member.id)) return;

    const destinationChannelId = newState.channelId;
    const eventTime = Date.now();
    let moveEntry = null;

    // Discord groups repeated MemberMove actions into one audit entry and
    // increments extra.count. Track the count, not just the audit entry ID.
    try {
        for (let attempt = 0; attempt < 15; attempt++) {
            if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 600));

            const auditLogs = await member.guild.fetchAuditLogs({
                type: 26,
                limit: 100
            });

            for (const entry of auditLogs.entries.values()) {
                const age = Date.now() - entry.createdTimestamp;
                const recent = age >= 0 && age <= 15000;
                const auditDestinationId =
                    entry.extra?.channel?.id ||
                    entry.extra?.channelId ||
                    entry.extra?.channel_id;
                const executor = entry.executor;
                const currentCount = Number(entry.extra?.count || 0);
                const previousCount = voiceMoveAuditCounts.get(entry.id);

                // Always refresh the cached count so an unrelated/self move
                // cannot be mistaken for a later moderator move.
                if (previousCount === undefined) {
                    const createdForThisEvent = entry.createdTimestamp >= eventTime - 3000;
                    // A new grouped entry may already contain several rapid moves.
                    // Consume only one count for this queued voice event.
                    voiceMoveAuditCounts.set(entry.id, currentCount - 1);
                    if (
                        createdForThisEvent &&
                        currentCount > 0 &&
                        recent &&
                        auditDestinationId === destinationChannelId &&
                        executor &&
                        executor.id !== client.user.id &&
                        executor.id !== member.id
                    ) {
                        voiceMoveAuditCounts.set(entry.id, currentCount);
                        moveEntry = entry;
                        break;
                    } else {
                        voiceMoveAuditCounts.set(entry.id, currentCount);
                    }
                } else if (currentCount > previousCount) {
                    // An existing grouped audit entry may be much older than the
                    // latest action. A count increase is the new action signal;
                    // do not reject it based on the entry's original timestamp.
                    // Consume one increment only. Remaining increments stay pending
                    // for the next queued voiceStateUpdate event.
                    voiceMoveAuditCounts.set(entry.id, previousCount + 1);

                    if (
                        auditDestinationId === destinationChannelId &&
                        executor &&
                        executor.id !== client.user.id &&
                        executor.id !== member.id
                    ) {
                        moveEntry = entry;
                        break;
                    }
                } else if (currentCount < previousCount) {
                    // Discord may return a refreshed/compacted audit entry set.
                    voiceMoveAuditCounts.set(entry.id, currentCount);
                }
            }

            if (moveEntry) break;
        }
    } catch (auditError) {
        console.error("[VOICE GUARD] Could not read Audit Log; member was NOT moved back:", auditError);
        return;
    }

    if (!moveEntry) {
        console.log("[VOICE GUARD] No new matching moderator MemberMove count. Leaving " +
            member.user.tag + " in destination channel " + destinationChannelId + ".");
        return;
    }

    const actor = moveEntry.executor;

    // Exempt this mover: allow the move and skip all restoration/DM warnings.
    if (actor.id === VOICE_MOVE_EXEMPT_USER_ID) {
        console.log("[VOICE GUARD] Exempt mover " + actor.id + " moved " + member.user.tag + "; allowing the move without warnings.");
        const exemptMoveLog = new EmbedBuilder()
            .setColor("#8B0000")
            .setTitle("ℹ️ تسجيل سحب عضو - مسموح")
            .setDescription("تم رصد سحب عضو من الروم المحمي بواسطة الشخص المستثنى من الحماية.")
            .addFields(
                { name: "الشخص الذي قام بالسحب", value: "<@" + actor.id + ">\n" + (actor.tag || actor.username) + "\nID: `" + actor.id + "`", inline: false },
                { name: "العضو المسحوب", value: "<@" + member.id + ">\n" + member.user.tag + "\nID: `" + member.id + "`", inline: false },
                { name: "من", value: "<#" + VOICE_CHANNEL_ID + ">", inline: true },
                { name: "إلى", value: "<#" + destinationChannelId + ">", inline: true },
                { name: "النتيجة", value: "السحب مسموح ولم يتم إرجاع العضو.", inline: false }
            )
            .setTimestamp();
        await sendVoiceProtectionLog(exemptMoveLog);
        return;
    }

    // The member may have changed channels while the Audit Log was loading.
    if (member.voice.channelId !== destinationChannelId) return;

    voiceRestoreInProgress.add(member.id);
    try {
        await member.voice.setChannel(
            VOICE_CHANNEL_ID,
            "Restore member moved by another user from the protected voice channel"
        );
        console.log("[VOICE GUARD] Restored " + member.user.tag + " after move by " +
            (actor.tag || actor.username) + ".");
    } catch (restoreError) {
        console.error("[VOICE GUARD] Failed to restore member " + member.id +
            ". Check Move Members permission in BOTH voice channels:", restoreError);
        const failedMoveLog = new EmbedBuilder()
            .setColor("#8B0000")
            .setTitle("⚠️ محاولة سحب عضو - فشل إرجاعه")
            .addFields(
                { name: "الشخص الذي قام بالسحب", value: "<@" + actor.id + ">\n" + (actor.tag || actor.username) + "\nID: `" + actor.id + "`", inline: false },
                { name: "العضو المسحوب", value: "<@" + member.id + ">\n" + member.user.tag + "\nID: `" + member.id + "`", inline: false },
                { name: "من", value: "<#" + VOICE_CHANNEL_ID + ">", inline: true },
                { name: "إلى", value: "<#" + destinationChannelId + ">", inline: true },
                { name: "النتيجة", value: "تم رصد المحاولة لكن البوت فشل في إرجاع العضو. راجع صلاحيات Move Members.", inline: false }
            )
            .setTimestamp();
        await sendVoiceProtectionLog(failedMoveLog);
        voiceRestoreInProgress.delete(member.id);
        return;
    }

    setTimeout(() => voiceRestoreInProgress.delete(member.id), 5000);

    const blockedMoveLog = new EmbedBuilder()
        .setColor("#8B0000")
        .setTitle("🚨 محاولة سحب عضو غير مسموح بها")
        .setDescription("تم رصد محاولة سحب عضو من الروم المحمي وتم إرجاعه تلقائيًا.")
        .addFields(
            { name: "الشخص الذي قام بالسحب", value: "<@" + actor.id + ">\n" + (actor.tag || actor.username) + "\nID: `" + actor.id + "`", inline: false },
            { name: "العضو المسحوب", value: "<@" + member.id + ">\n" + member.user.tag + "\nID: `" + member.id + "`", inline: false },
            { name: "من", value: "<#" + VOICE_CHANNEL_ID + ">", inline: true },
            { name: "إلى", value: "<#" + destinationChannelId + ">", inline: true },
            { name: "النتيجة", value: "تم منع السحب وإرجاع العضو للروم المحمي.", inline: false }
        )
        .setTimestamp();
    await sendVoiceProtectionLog(blockedMoveLog);

    const warningEmbed = new EmbedBuilder()
        .setColor("#8B0000")
        .setTitle("⚠️ تحذير: ممنوع سحب الأعضاء")
        .setDescription("محاولة سحب عضو من روم <#" + VOICE_CHANNEL_ID + "> غير مسموح بها. من فضلك لا تكرر هذا التصرف.")
        .setTimestamp();

    const memberNoticeEmbed = new EmbedBuilder()
        .setColor("#8B0000")
        .setTitle("🔔 تنبيه بخصوص روم الفويس")
        .setDescription("تمت محاولة سحبك من روم <#" + VOICE_CHANNEL_ID + ">.")
        .addFields(
            { name: "بواسطة", value: "<@" + actor.id + ">\nUser: " + (actor.tag || actor.username) + "\nID: \x60" + actor.id + "\x60", inline: false },
            { name: "الروم", value: "<#" + VOICE_CHANNEL_ID + ">", inline: false }
        )
        .setTimestamp();

    try {
        await actor.send({ embeds: [warningEmbed] });
        console.log("[VOICE GUARD] Sent warning DM to mover " + actor.id + ".");
    } catch (dmError) {
        console.warn("[VOICE GUARD] Could not DM mover " + actor.id + ":", dmError.message);
    }

    try {
        await member.send({ embeds: [memberNoticeEmbed] });
        console.log("[VOICE GUARD] Sent notice DM to affected member " + member.id + ".");
    } catch (dmError) {
        console.warn("[VOICE GUARD] Could not DM affected member " + member.id + ":", dmError.message);
    }
    };

    // Queue all outgoing moves. This prevents simultaneous handlers from
    // reading and consuming the same Audit Log count increase.
    voiceMoveQueue = voiceMoveQueue
        .then(processMove)
        .catch(error => console.error("[VOICE GUARD] Queued move processing failed:", error));
    return;
});
// ===========================
// دخول عضو جديد
// ===========================

client.on("guildMemberAdd", async (member) => {

    const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
    if (!channel) return;

    const embed = new EmbedBuilder()
    .setColor("#8B0000")
    .setTitle("🎉 أهلاً بك في Elsisy Communtity")

    .setDescription(`💙 أهلاً وسهلاً بك يا ${member}`)

    .addFields(
        {
            name: "👤 معلومات عضويتك",
            value:
`📝 **الاسم**
\`${member.user.username}\`

🆔 **ID**
\`${member.user.id}\`

📅 **تاريخ الدخول**
<t:${Math.floor(Date.now() / 1000)}:F>`,
            inline: false
        },
        {
            name: "📋 القوانين المهمة",
            value:
`✅ اقرأ جميع القوانين قبل البدء
✅ احترم جميع الأعضاء
✅ لا تشارك محتوى مزعج
🎉 استمتع بالمجتمع`,
            inline: false
        }
    )

    .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))

    .setImage("https://cdn.discordapp.com/attachments/1469082883498184899/1576291443205480508/file_000000000eb8821085b6a371a2407c35.png?ex=6b0c634e&is=6b0b11ce&hm=3ca77c27ac08b189e18c77b171ad73e4fa937d6d21491697dd093481dad1348f&a2&hm=fb4574e2620231196f4ed4e39ecc0c8a5664b584eb9357f9ef1563382eeb7d37&")

    .setFooter({
        text: "نتمني لك وقتا رائعا معنا | Elsisy Community",
        iconURL: "https://cdn.discordapp.com/attachments/1469082883498184899/1576292333689774350/file_00000000d56882109603ce1529f02714.png?ex=6b0c6422&is=6b0b12a2&hm=fb4574e2620231196f4ed4e39ecc0c8a5664b584eb9357f9ef1563382eeb7d37&"
    })

    .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("rules_button")
            .setLabel("📖 قراءة القوانين")
            .setStyle(ButtonStyle.Secondary)
    );

    channel.send({
        content: `${member}`,
        embeds: [embed],
        components: [row]
    });

});

// ===========================
// زر القوانين
// ===========================

client.on("interactionCreate", async (interaction) => {

    if (!interaction.isButton()) return;

    if (interaction.customId === "rules_button") {

        await interaction.reply({
            content: `📜 توجه إلى روم القوانين: <#${RULES_CHANNEL_ID}>`,
            ephemeral: true
        });

    }

});

client.once('clientReady', async () => {

    console.log(`${client.user.tag} Online`);

    const channel = await client.channels.fetch(CHANNEL_ID);

    async function updatePanel() {

        try {

            // =====================================
            // السيرفر
            // =====================================

            const guild = await client.guilds.fetch(GUILD_ID);

            // Avoid full member fetch (Gateway opcode 8); use the existing cache.

            // =====================================
            // عدد الاونلاين
            // =====================================

            const onlineMembers = guild.members.cache.filter(
    member =>
        member.presence &&
        member.presence.status !== 'offline'
).size;

            // =====================================
            // عدد الاعضاء
            // =====================================

            const totalMembers = guild.memberCount;


            // =====================================
            // الحالة
            // =====================================

            const statusText = SERVER_ONLINE
                ? '🟢 Online '
                : '🔴 Offline';


            // =====================================
            // لون الـ Embed
            // =====================================

            const embedColor = '#8B0000';


            // =====================================
            // EMBED
            // =====================================

            const embed = new EmbedBuilder()

            .setColor(embedColor)

            .setAuthor({
                name: 'Elsusy Server States',
                iconURL: LOGO
            })

            .setTitle(' 𝐄𝐥𝐬𝐢𝐬𝐲 𝐂𝐨𝐦𝐦𝐮𝐧𝐢𝐭𝐲 ')

            .setThumbnail(LOGO)

            .addFields(

                {
                    name: 'حالة السيرفر',
                    value: `\`\`\`${statusText}\`\`\``,
                    inline: true
                },

                {
                    name: 'الأعضاء المتصلين 👥',
                    value: `\`\`\`${onlineMembers} / ${totalMembers}\`\`\``,
                    inline: true
                },

                {
                    name: 'دخول السيرفر 🌍',
                    value: `\`\`\`https://discord.gg/Elsisy\`\`\``,
                    inline: false
                }

            )

            .setImage('https://cdn.discordapp.com/attachments/1469082883498184899/1576291443205480508/file_000000000eb8821085b6a371a2407c35.png?ex=6b0c634e&is=6b0b11ce&hm=3ca77c27ac08b189e18c77b171ad73e4fa937d6d21491697dd093481dad1348f&')

            .setFooter({
                text: 'Updated every minute'
            })

            .setTimestamp();


            // =====================================
            // الأزرار
            // =====================================

            const row = new ActionRowBuilder()
            .addComponents(

                new ButtonBuilder()
                .setLabel('💬 دخول السيرفر')
                .setStyle(ButtonStyle.Link)
                .setURL('https://discord.gg/dZUqZ9sxz')
            );


            // =====================================
            // تعديل الرسالة
            // =====================================

            const messages = await channel.messages.fetch({
                limit: 10
            });

            const oldMessage = messages.find(
                m => m.author.id === client.user.id
            );

            if (oldMessage) {

                await oldMessage.edit({
                    embeds: [embed],
                    components: [row]
                });

            } else {

                await channel.send({
                    embeds: [embed],
                    components: [row]
                });

            }

        } catch (err) {

            console.log(err);

        }

    }

    updatePanel();

    setInterval(updatePanel, 60000);

});

// ===========================
//تشغيل البوت
// ===========================

require("./massages")(client);

client.login(process.env.TOKEN);
