require("dotenv").config();

const {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    SlashCommandBuilder,
    REST,
    Routes
} = require("discord.js");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.GuildVoiceStates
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
new SlashCommandBuilder()
.setName("roles")
.setDescription("Send notification roles panel")
.toJSON()
];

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

//==============================

client.once("ready", () => {
console.log(`${client.user.tag} Ready`);
});

//==============================

client.on("interactionCreate", async interaction => {

if (interaction.isChatInputCommand()) {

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
                    "🔒 **من فضلك لا تحاول الدخول إلى هذا الروم مرة أخرى بدون الحصول على الصلاحية المطلوبة.**\n\n" +
                    "إذا كنت تعتقد أن هذا حدث بالخطأ، تواصل مع إدارة السيرفر."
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
                    voiceMoveAuditCounts.set(entry.id, currentCount);
                    if (
                        createdForThisEvent &&
                        currentCount > 0 &&
                        recent &&
                        auditDestinationId === destinationChannelId &&
                        executor &&
                        executor.id !== client.user.id &&
                        executor.id !== member.id
                    ) {
                        moveEntry = entry;
                        break;
                    }
                } else if (currentCount > previousCount) {
                    // An existing grouped audit entry may be much older than the
                    // latest action. A count increase is the new action signal;
                    // do not reject it based on the entry's original timestamp.
                    voiceMoveAuditCounts.set(entry.id, currentCount);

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

            await guild.members.fetch();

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

client.login(process.env.TOKEN);
