import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Collection, SlashCommandBuilder } from 'discord.js';
import { executePrefixCommand } from '../src/utils/prefixCommands.js';
import announce from '../src/commands/administration/announce.js';
import giveawayCommand from '../src/commands/entertainment/giveaway.js';

function createMessage(content) {
  const sent = [];
  const channel = {
    id: 'channel',
    async send(payload) {
      const message = {
        payload,
        editable: true,
        async edit(nextPayload) {
          this.payload = nextPayload;
          return this;
        }
      };
      sent.push(message);
      return message;
    }
  };
  const guild = { id: 'guild', members: { cache: new Map(), fetch: async () => null } };
  const author = { id: 'user', bot: false };
  const message = {
    content,
    guild,
    channel,
    author,
    member: { permissions: { has: () => true } },
    attachments: new Collection(),
    mentions: { users: new Collection(), channels: new Collection() },
    createdTimestamp: 123,
    async reply(payload) {
      return channel.send(typeof payload === 'string' ? { content: payload } : payload);
    }
  };
  return {
    sent,
    message
  };
}

test('prefix adapter routes quoted multiword options and subcommands to existing handlers', async () => {
  let received;
  const command = {
    data: new SlashCommandBuilder()
      .setName('fixture')
      .setDescription('Test command')
      .addSubcommand((subcommand) => subcommand
        .setName('send')
        .setDescription('Send a message')
        .addStringOption((option) => option.setName('text').setDescription('Text').setRequired(true))),
    async execute(interaction) {
      received = {
        subcommand: interaction.options.getSubcommand(),
        text: interaction.options.getString('text')
      };
      await interaction.deferReply();
      await interaction.editReply({ content: 'done', ephemeral: true });
    }
  };
  const { message, sent } = createMessage('!fixture send "hello from prefix"');
  const client = { config: { commandPrefix: '!' }, commands: new Collection([['fixture', command]]) };

  assert.equal(await executePrefixCommand(message, client), true);
  assert.deepEqual(received, { subcommand: 'send', text: 'hello from prefix' });
  assert.deepEqual(sent[0].payload, { content: 'done' });
});

test('prefix adapter enforces slash command default permissions', async () => {
  const command = {
    data: new SlashCommandBuilder()
      .setName('restricted')
      .setDescription('Restricted command')
      .setDefaultMemberPermissions(8n),
    async execute() {
      assert.fail('Restricted handler must not run.');
    }
  };
  const { message, sent } = createMessage('!restricted');
  message.member.permissions.has = () => false;
  const client = { config: { commandPrefix: '!' }, commands: new Collection([['restricted', command]]) };

  assert.equal(await executePrefixCommand(message, client), true);
  assert.match(sent[0].payload.content, /gerekli yetkin yok/);
});

test('prefix commands can send announcements and start giveaways through existing handlers', async () => {
  const { message, sent } = createMessage('!announce <#123456789012345678> "Hello from VEXORYN"');
  const channel = message.channel;
  channel.id = '123456789012345678';
  channel.guildId = message.guild.id;
  channel.name = 'general';
  channel.permissionsFor = () => ({ has: () => true });
  message.guild.channels = { cache: new Map([[channel.id, channel]]) };
  message.guild.members = { me: {} };
  const audit = [];
  const client = {
    config: { commandPrefix: '!' },
    commands: new Collection([['announce', announce]]),
    db: {
      addSecurityEvent: (...args) => audit.push(args),
      getGuildSettings: () => ({ log_channel_id: null })
    }
  };

  assert.equal(await executePrefixCommand(message, client), true);
  assert.equal(sent[0].payload.embeds[0].data.description, 'Hello from VEXORYN');
  assert.equal(sent.length, 2);
  assert.equal(audit[0][1], 'Panel/komut duyurusu gönderildi');

  const giveawayFixture = createMessage('!giveaway start <#123456789012345678> "Nitro one month" 60 1');
  giveawayFixture.message.channel.id = '123456789012345678';
  giveawayFixture.message.channel.guildId = giveawayFixture.message.guild.id;
  giveawayFixture.message.channel.name = 'general';
  giveawayFixture.message.channel.permissionsFor = () => ({ has: () => true });
  giveawayFixture.message.guild.channels = { cache: new Map([[giveawayFixture.message.channel.id, giveawayFixture.message.channel]]) };
  giveawayFixture.message.guild.members = { me: {} };
  let storedGiveaway;
  client.commands = new Collection([['giveaway', giveawayCommand]]);
  client.db = {
    createGiveaway: (giveaway) => { storedGiveaway = { ...giveaway, status: 'pending' }; },
    activateGiveaway: (id, messageId) => { storedGiveaway = { ...storedGiveaway, id, message_id: messageId, status: 'active' }; },
    addSecurityEvent: (...args) => audit.push(args),
    getGiveaway: () => storedGiveaway
  };

  assert.equal(await executePrefixCommand(giveawayFixture.message, client), true);
  assert.equal(storedGiveaway.prize, 'Nitro one month');
  assert.equal(storedGiveaway.winnerCount, 1);
  assert.equal(storedGiveaway.status, 'active');
  assert.equal(giveawayFixture.sent.length, 2);
});
