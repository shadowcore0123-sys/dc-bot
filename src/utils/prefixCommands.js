import { PermissionFlagsBits } from 'discord.js';

const userOptionType = 6;
const channelOptionType = 7;
const attachmentOptionType = 11;
const missingDiscordResourceCodes = new Set([10003, 10007, 10011, 10013]);
const commandCooldowns = new Map();

function tokenizeArguments(value) {
  return [...value.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)]
    .map((match) => match[1] ?? match[2] ?? match[3]);
}

function mentionId(value, pattern) {
  return value.match(pattern)?.[1] || value;
}

function parseBoolean(value) {
  if (['true', 'on', 'yes', 'açık', 'acik', '1'].includes(value.toLowerCase())) return true;
  if (['false', 'off', 'no', 'kapalı', 'kapali', '0'].includes(value.toLowerCase())) return false;
  return null;
}

function parseValue(option, token) {
  if (option.type === 4) {
    const value = Number(token);
    return Number.isInteger(value) ? value : null;
  }
  if (option.type === 10) {
    const value = Number(token);
    return Number.isFinite(value) ? value : null;
  }
  if (option.type === 5) return parseBoolean(token);
  if (option.type === userOptionType) return mentionId(token, /^<@!?(\d+)>$/);
  if (option.type === channelOptionType) return mentionId(token, /^<#(\d+)>$/);
  if (option.type === 8) return mentionId(token, /^<@&(\d+)>$/);
  if (option.type === 3) return token;
  return null;
}

async function resolveOption(option, value, message, client, attachmentIndex) {
  if (option.type === attachmentOptionType) {
    return [...message.attachments.values()][attachmentIndex] || null;
  }
  if (value === null || value === undefined) return null;
  if (option.type === userOptionType) {
    const mentioned = message.mentions.users.get(value);
    return mentioned || client.users.cache.get(value) || await client.users.fetch(value);
  }
  if (option.type === channelOptionType) {
    return message.guild.channels.cache.get(value)
      || message.mentions.channels.get(value)
      || await message.guild.channels.fetch(value);
  }
  if (option.type === 8) {
    return message.guild.roles.cache.get(value) || await message.guild.roles.fetch(value);
  }
  return value;
}

function makeOptions(subcommand, values, resolved) {
  const get = (name, required = false) => {
    const value = resolved.get(name) ?? values.get(name) ?? null;
    if (required && value === null) throw new Error(`Eksik veya geçersiz seçenek: ${name}`);
    return value;
  };
  return {
    getSubcommand(required = true) {
      if (!subcommand && required) throw new Error('Bu komut bir alt komut gerektiriyor.');
      return subcommand;
    },
    getString: (name, required) => get(name, required),
    getInteger: (name, required) => get(name, required),
    getNumber: (name, required) => get(name, required),
    getBoolean: (name, required) => get(name, required),
    getUser: (name, required) => get(name, required),
    getMember: (name, required) => {
      const user = get(name, required);
      return user ? resolved.get(`${name}:member`) || null : null;
    },
    getChannel: (name, required) => get(name, required),
    getRole: (name, required) => get(name, required),
    getAttachment: (name, required) => get(name, required)
  };
}

function toMessagePayload(payload) {
  if (typeof payload === 'string') return { content: payload };
  if (!payload || typeof payload !== 'object') return { content: '' };
  const { flags, ephemeral, fetchReply, ...messagePayload } = payload;
  return messagePayload;
}

async function prepareCommand(command, args, message, client) {
  const schema = command.data.toJSON();
  let subcommand = null;
  let options = schema.options || [];
  let remainingArgs = args;
  const subcommands = options.filter((option) => option.type === 1);
  if (subcommands.length) {
    subcommand = args[0]?.toLowerCase();
    const selected = subcommands.find((option) => option.name === subcommand);
    if (!selected) {
      const names = subcommands.map((option) => option.name).join(' | ');
      return { usageError: `Kullanım: \`!${schema.name} <${names}>\`` };
    }
    options = selected.options || [];
    remainingArgs = args.slice(1);
  }

  const values = new Map();
  const resolved = new Map();
  let cursor = 0;
  let attachmentIndex = 0;
  for (const [index, option] of options.entries()) {
    if (option.type === attachmentOptionType) {
      const attachment = [...message.attachments.values()][attachmentIndex];
      attachmentIndex += 1;
      if (attachment) resolved.set(option.name, attachment);
      else if (option.required) return { usageError: `Eksik dosya: \`${option.name}\` seçeneği için mesaja görsel ekle.` };
      continue;
    }

    if (cursor >= remainingArgs.length) {
      if (option.required) return { usageError: `Eksik seçenek: \`${option.name}\`.` };
      continue;
    }
    const token = option.type === 3 && index === options.length - 1
      ? remainingArgs.slice(cursor).join(' ')
      : remainingArgs[cursor];
    cursor = option.type === 3 && index === options.length - 1
      ? remainingArgs.length
      : cursor + 1;
    const value = parseValue(option, token);
    if (value === null) {
      return { usageError: `\`${option.name}\` için geçerli bir değer girmelisin.` };
    }
    if (option.choices?.length && !option.choices.some((choice) => choice.value === value)) {
      return { usageError: `\`${option.name}\` için geçerli seçenekler: ${option.choices.map((choice) => choice.value).join(', ')}.` };
    }
    values.set(option.name, value);
    if ([userOptionType, channelOptionType, 8].includes(option.type)) {
      try {
        const resolvedValue = await resolveOption(option, value, message, client, attachmentIndex - (option.type === attachmentOptionType ? 1 : 0));
        if (!resolvedValue) {
          return { usageError: `\`${option.name}\` için verilen kullanıcı, kanal veya rol bulunamadı.` };
        }
        resolved.set(option.name, resolvedValue);
        if (option.type === userOptionType) {
          const member = message.guild.members.cache.get(value) || await message.guild.members.fetch(value);
          resolved.set(`${option.name}:member`, member);
        }
      } catch (error) {
        if (missingDiscordResourceCodes.has(error.code)) {
          return { usageError: `\`${option.name}\` için verilen kullanıcı, kanal veya rol bulunamadı.` };
        }
        throw error;
      }
    }
  }
  return { subcommand, values, resolved };
}

export async function executePrefixCommand(message, client) {
  if (!message.guild || message.author.bot) return false;
  const prefix = client.config.commandPrefix || '!';
  if (!message.content.startsWith(prefix)) return false;
  const args = tokenizeArguments(message.content.slice(prefix.length).trim());
  const name = args.shift()?.toLowerCase();
  if (!name) return false;
  const command = client.commands.get(name);
  if (!command) return false;

  const cooldownKey = `${message.guild.id}:${message.author.id}:${name}`;
  const previous = commandCooldowns.get(cooldownKey) || 0;
  if (Date.now() - previous < 1200) {
    await message.reply('Komutları biraz daha yavaş kullan.');
    return true;
  }
  commandCooldowns.set(cooldownKey, Date.now());
  if (commandCooldowns.size > 2000) {
    const cutoff = Date.now() - 60_000;
    for (const [key, time] of commandCooldowns) {
      if (time < cutoff) commandCooldowns.delete(key);
    }
  }

  const schema = command.data.toJSON();
  if (schema.default_member_permissions
    && !message.member?.permissions.has(BigInt(schema.default_member_permissions))) {
    await message.reply('Bu komutu kullanmak için sunucuda gerekli yetkin yok.');
    return true;
  }

  const prepared = await prepareCommand(command, args, message, client);
  if (prepared.usageError) {
    await message.reply(prepared.usageError);
    return true;
  }

  let lastReply = null;
  let deferred = false;
  const interaction = {
    user: message.author,
    member: message.member,
    guild: message.guild,
    guildId: message.guild.id,
    channel: message.channel,
    channelId: message.channel.id,
    memberPermissions: message.member?.permissions,
    createdTimestamp: message.createdTimestamp,
    options: makeOptions(prepared.subcommand, prepared.values, prepared.resolved),
    replied: false,
    deferred: false,
    async deferReply() {
      deferred = true;
      this.deferred = true;
    },
    async reply(payload) {
      if (deferred) return this.editReply(payload);
      lastReply = await message.channel.send(toMessagePayload(payload));
      this.replied = true;
      return lastReply;
    },
    async editReply(payload) {
      const normalized = toMessagePayload(payload);
      if (lastReply?.editable) {
        lastReply = await lastReply.edit(normalized);
      } else {
        lastReply = await message.channel.send(normalized);
      }
      this.replied = true;
      this.deferred = false;
      deferred = false;
      return lastReply;
    },
    async followUp(payload) {
      lastReply = await message.channel.send(toMessagePayload(payload));
      this.replied = true;
      return lastReply;
    },
    async fetchReply() {
      return lastReply;
    }
  };

  await command.execute(interaction, client);
  return true;
}
