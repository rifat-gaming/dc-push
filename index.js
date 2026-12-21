// অপ্রত্যাশিত এরর থেকে ক্র্যাশ প্রোটেকশন
process.on('uncaughtException', (err) => {
  console.error('Ignored Error:', err?.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Ignored Rejection:', reason);
});

const { Client, RichPresence, Message } = require('discord.js-selfbot-v13');
const express = require('express');
const app = express();

// ডিসকর্ডের নতুন Container/MessageComponent ক্র্যাশ মূল থেকেই বন্ধ করা
if (Message && Message.prototype && Message.prototype._patch) {
  const originalPatch = Message.prototype._patch;
  Message.prototype._patch = function (data) {
    if (data && Array.isArray(data.components) && data.components.length > 0) {
      data = { ...data, components: [] };
    }
    return originalPatch.call(this, data);
  };
  console.log('MessageComponentType patch active!');
} else {
  console.warn('Warning: Message._patch পাওয়া যায়নি।');
}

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

TOKENS.forEach((token, index) => {
  if (!token) return;

  const client = new Client({
    checkUpdate: false,
    syncStatus: false,
    patchVoice: true
  });

  let reconnectTimer = null;
  let lastJoin = 0;

  const scheduleReconnect = (ms = 15000) => {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectToVC();
    }, ms);
  };

  // ভিসি-তে জয়েন করার ফাংশন (কুলডাউন ও ভেরিফিকেশনসহ)
  const connectToVC = async () => {
    if (!VC_ID) {
      console.error(`[ID ${index + 1}] এরর: Environment-এ VC_ID বা CHANNEL_ID সেট করা নেই!`);
      return;
    }

    if (Date.now() - lastJoin < 10000) return;

    try {
      const channel = await client.channels.fetch(VC_ID);
      if (!channel || !channel.guild) {
        console.error(`[ID ${index + 1}] এরর: চ্যানেল পাওয়া যায়নি বা এটি সার্ভারের চ্যানেল নয় (ID: ${VC_ID})`);
        return;
      }

      // আগে থেকেই ওই ভিসি-তে থাকলে নতুন করে রিকোয়েস্ট পাঠাবে না
      const currentVS = channel.guild.voiceStates.cache.get(client.user.id);
      if (currentVS && currentVS.channelId === channel.id) {
        return;
      }

      lastJoin = Date.now();
      console.log(`[ID ${index + 1}] ${client.user.tag} -> জয়েন চেষ্টা: ${channel.name} (Type: ${channel.type})`);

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

      // ৫ সেকেন্ড পর চেক করা হবে ডিসকর্ড সত্যিই ভিসি-তে ঢুকিয়েছে কি না
      setTimeout(() => {
        const vs = channel.guild.voiceStates.cache.get(client.user.id);
        console.log(`[ID ${index + 1}] ভিসি স্ট্যাটাস চেক -> channelId: ${vs?.channelId || 'ঢোকেনি'}`);
      }, 5000);
    } catch (err) {
      console.error(`[ID ${index + 1}] ভিসি জয়েন এরর:`, err.message);
      scheduleReconnect(15000);
    }
  };

  // ভিসি-তে ঢোকা বা বের হয়ে যাওয়া ট্র্যাক করা এবং অটো-রিজয়েন
  client.on('voiceStateUpdate', (oldState, newState) => {
    if (newState.id !== client.user.id) return;

    if (newState.channelId === VC_ID) {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (oldState.channelId !== VC_ID) {
        console.log(`[ID ${index + 1}] নিশ্চিত: ভিসি-তে আছে! (mute: ${newState.selfMute}, deaf: ${newState.selfDeaf})`);
      }
    } else if (oldState.channelId === VC_ID && newState.channelId !== VC_ID) {
      console.log(`[ID ${index + 1}] ভিসি থেকে বের হয়ে গেছে! (নতুন: ${newState.channelId || 'কেটে গেছে'}) -> ১৫ সেকেন্ড পর আবার চেষ্টা...`);
      scheduleReconnect(15000);
    }
  });

  client.on('ready', async () => {
    console.log(`[ID ${index + 1}] ${client.user.tag} লগইন সফল!`);
    await delay(3000);
    await connectToVC();

    // স্ট্রিমিং স্ট্যাটাস
    await delay(2000);
    try {
      const r = new RichPresence(client)
        .setType('STREAMING')
        .setURL('https://www.twitch.tv/discord')
        .setName('Chithi Ghor')
        .setStartTimestamp(Date.now())
        .setAssetsLargeText('Chithi Ghor');

      client.user.setActivity(r);
      console.log(`[ID ${index + 1}] স্ট্যাটাস সেট সফল!`);
    } catch (err) {
      console.error('স্ট্যাটাস সেট এরর:', err.message);
    }
  });

  client.on('shardResume', () => {
    console.log(`[ID ${index + 1}] কানেকশন রিজিউম হয়েছে, ভিসি চেক করা হচ্ছে...`);
    scheduleReconnect(5000);
  });

  client.on('shardDisconnect', () => {
    console.log(`[ID ${index + 1}] ডিসকানেক্টেড! ৭ সেকেন্ড পর আবার চেষ্টা করা হচ্ছে...`);
    setTimeout(() => client.login(token).catch(() => {}), 7000);
  });

  setTimeout(() => {
    client.login(token).catch(() => console.error(`[ID ${index + 1}] লগইন ব্যর্থ!`));
  }, index * 6000);
});
