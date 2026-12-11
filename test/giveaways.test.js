import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createDatabase } from '../src/database/database.js';
import { createGiveaway, finishGiveaway, handleGiveawayButton } from '../src/systems/entertainment/giveaways.js';

test('giveaways persist entries, prevent duplicates, and publish one winner', async () => {
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'vexoryn-giveaway-test-'));
  process.env.RAILWAY_VOLUME_MOUNT_PATH = tempDirectory;
  const db = await createDatabase();
  const sent = [];
  let editedGiveaway = false;
  const channel = {
    id: 'channel-1',
    isTextBased: () => true,
    async send(payload) {
      sent.push(payload);
      return { id: 'message-1' };
    },
    messages: {
      async fetch() {
        return { async edit() { editedGiveaway = true; } };
      }
    }
  };
  const client = {
    db,
    channels: { cache: new Map([['channel-1', channel]]) }
  };
  const guild = { id: 'guild-1' };

  try {
    const giveaway = await createGiveaway(client, {
      guild,
      channel,
      prize: 'Test prize',
      durationMinutes: 30,
      winnerCount: 1,
      createdBy: 'owner-1'
    });
    assert.equal(giveaway.status, 'active');
    assert.equal(giveaway.message_id, 'message-1');
    assert.equal(sent[0].components[0].components[0].data.custom_id, `giveaway:enter:${giveaway.id}`);

    const replies = [];
    const interaction = {
      customId: `giveaway:enter:${giveaway.id}`,
      guildId: guild.id,
      user: { id: 'member-1' },
      async reply(payload) { replies.push(payload); }
    };
    await handleGiveawayButton(interaction, client);
    await handleGiveawayButton(interaction, client);
    assert.equal(replies.length, 2);
    assert.match(replies[0].content, /katıldın/);
    assert.match(replies[1].content, /zaten katılmışsın/);

    db.addGiveawayEntry(giveaway.id, 'member-2');
    const result = await finishGiveaway(client, giveaway.id, guild.id);
    assert.equal(result.ended, true);
    assert.equal(result.entryCount, 2);
    assert.equal(result.winners.length, 1);
    assert.equal(db.getGiveaway(giveaway.id).status, 'ended');
    assert.equal(editedGiveaway, true);
    assert.equal(sent.length, 2);
    assert.equal(sent[1].allowedMentions.users.length, 1);
  } finally {
    db.close();
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});
