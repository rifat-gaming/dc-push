// ক্র্যাশ প্রোটেকশন (ডিসকর্ডের নতুন কম্পোনেন্ট এরর ইগনোর করবে)
process.on('uncaughtException', (err) => {
  console.error('Ignored Error:', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('Ignored Rejection:', reason);
});

const { Client, RichPresence } = require('discord.js-selfbot-v13');
const express = require('express');
const app = express();

// Render সার্ভার সচল রাখার জন্য এক্সপ্রেস পোর্ট
const port = process.env.PORT || 8080;
app.get('/', (req, res) => {
  res.send('২টি অ্যাকাউন্টই ২৪ ঘণ্টা আনমিউট অবস্থায় ভিসি-তে সক্রিয় আছে!');
});
app.listen(port, () => console.log(`Server running on port ${port}`));

// রেন্ডারের Environment থেকে ২টি টোকেন নেওয়া হচ্ছে
const TOKENS = [
  process.env.DISCORD_TOKEN,   // ১ম আইডির টোকেন
  process.env.DISCORD_TOKEN_2  // ২য় আইডির টোকেন
];

const VC_ID = process.env.VC_ID || process.env.CHANNEL_ID;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

TOKENS.forEach(async (token, index) => {
  if (!token) return;

  const client = new Client({
    checkUpdate: false,
    syncStatus: false,
    patchVoice: true
  });

  // ভিসি-তে জয়েন করার ফাংশন (ডিবাগ লগসহ)
  const connectToVC = async () => {
    if (!VC_ID) {
      console.error(`[ID ${index + 1}] এরর: Environment-এ VC_ID বা CHANNEL_ID সেট করা নেই!`);
      return;
    }

    try {
      const channel = await client.channels.fetch(VC_ID);
      if (!channel || !channel.guild) {
        console.error(`[ID ${index + 1}] এরর: চ্যানেল পাওয়া যায়নি বা এটি সার্ভারের চ্যানেল নয় (ID: ${VC_ID})`);
        return;
      }

      console.log(`[ID ${index + 1}] ${client.user.tag} -> চ্যানেল: ${channel.name} (Type: ${channel.type}, ID: ${channel.id})`);

      channel.guild.shard.send({
        op: 4,
        d: {
          guild_id: channel.guild.id,
          channel_id: channel.id,
          self_mute: false,
          self_deaf: false,
          self_video: false
        }
      });

      // ৩ সেকেন্ড পর চেক করা হবে ডিসকর্ড সত্যিই ভিসি-তে ঢুকিয়েছে কি না
      setTimeout(() => {
        const vs = channel.guild.voiceStates.cache.get(client.user.id);
        console.log(`[ID ${index + 1}] ভিসি স্ট্যাটাস চেক -> channelId: ${vs?.channelId || 'ঢোকেনি'}`);
      }, 3000);
    } catch (err) {
      console.error(`[ID ${index + 1}] ভিসি জয়েন এরর:`, err.message);
      setTimeout(connectToVC, 15000);
    }
  };

  client.on('ready', async () => {
    console.log(`[ID ${index + 1}] ${client.user.tag} লগইন সফল!`);
    await delay(3000);
    await connectToVC();

    // স্ট্রিমিং স্ট্যাটাস (Valid URL সহ ফিক্স করা হয়েছে)
    await delay(2000);
    try {
      const r = new RichPresence(client)
        .setType('STREAMING')
        .setURL('https://www.twitch.tv/discord') // ভ্যালিড Twitch চ্যানেল লিংক
        .setName('Chithi Ghor')
        .setStartTimestamp(Date.now())
        .setAssetsLargeText('Chithi Ghor');
      // ইমেজ বা বাটন যোগ করতে চাইলে সরাসরি ডাইরেক্ট লিংক (.png/.jpg) এবং আসল ইনভাইট কোড দিন

      client.user.setActivity(r);
      console.log(`[ID ${index + 1}] স্ট্যাটাস সেট সফল!`);
    } catch (err) {
      console.error('স্ট্যাটাস সেট এরর:', err.message);
    }
  });

  client.on('shardDisconnect', () => {
    console.log(`[ID ${index + 1}] ডিসকানেক্টেড! ৭ সেকেন্ড পর আবার চেষ্টা করা হচ্ছে...`);
    setTimeout(() => client.login(token).catch(() => {}), 7000);
  });

  setTimeout(() => {
    client.login(token).catch(() => console.error(`[ID ${index + 1}] লগইন ব্যর্থ!`));
  }, index * 6000);
});
