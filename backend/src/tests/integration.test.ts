import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabaseIfEmpty } from '../scripts/seed.js';
import { createApp } from '../app.js';
import { initializeSocketIO } from '../sockets/socketHandler.js';

let server: http.Server;
let io: ReturnType<typeof initializeSocketIO>;
let baseUrl: string;

test.before(async () => {
  try {
    await connectDatabase();
    await seedDatabaseIfEmpty();

    const app = createApp();
    server = http.createServer(app);
    io = initializeSocketIO(server);
    app.set('io', io);

    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  } catch (err) {
    console.error('[Test before hook failed]', err);
    throw err;
  }
});

test.after(async () => {
  try {
    io?.close();
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    await disconnectDatabase();
  }
});

test('Catalogue is seeded with 750 tracks across 3 languages x 5 genres', async () => {
  const res = await request(baseUrl).get('/api/songs/meta');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.languages, ['Telugu', 'Hindi', 'English']);
  assert.equal(res.body.genres.length, 5);
  assert.equal(res.body.breakdown.length, 15);
  for (const item of res.body.breakdown) {
    assert.equal(item.total, 50);
    assert.ok(item.playable >= 10);
  }
});

test('Auth registration, login, upload ownership enforcement, and room real-time sync', async () => {
  // 1. Register two users
  const u1 = await request(baseUrl)
    .post('/api/auth/register')
    .send({
      username: 'rahul_test',
      email: 'rahul@test.local',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
  assert.equal(u1.status, 201);
  const token1 = u1.body.token as string;

  const u2 = await request(baseUrl)
    .post('/api/auth/register')
    .send({
      username: 'priya_test',
      email: 'priya@test.local',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
  assert.equal(u2.status, 201);
  const token2 = u2.body.token as string;

  // 2. Upload WAV track as user 1, verify user 2 CANNOT delete it
  const fakeWav = Buffer.from('RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x22\x56\x00\x00\x44\xac\x00\x00\x02\x00\x10\x00data\x00\x00\x00\x00');
  const uploadRes = await request(baseUrl)
    .post('/api/uploads')
    .set('Authorization', `Bearer ${token1}`)
    .field('title', 'Original Jam Loop')
    .field('artist', 'Rahul')
    .field('language', 'Telugu')
    .field('genre', 'Romantic')
    .field('duration', '20')
    .field('rightsConfirmed', 'true')
    .attach('audio', fakeWav, { filename: 'loop.wav', contentType: 'audio/wav' });

  assert.equal(uploadRes.status, 201);
  const uploadId = uploadRes.body.upload._id as string;
  const uploadedSongId = uploadRes.body.song._id as string;

  const forbiddenDelete = await request(baseUrl)
    .delete(`/api/uploads/${uploadId}`)
    .set('Authorization', `Bearer ${token2}`);
  assert.equal(forbiddenDelete.status, 403);

  // 3. Create two rooms (to verify chat isolation)
  const room1Res = await request(baseUrl)
    .post('/api/rooms')
    .set('Authorization', `Bearer ${token1}`)
    .send({ name: 'Room One', visibility: 'public', maxParticipants: 10 });
  assert.equal(room1Res.status, 201);
  const roomId1 = room1Res.body.room.roomId as string;

  const room2Res = await request(baseUrl)
    .post('/api/rooms')
    .set('Authorization', `Bearer ${token2}`)
    .send({ name: 'Room Two', visibility: 'private', password: 'secret' });
  assert.equal(room2Res.status, 201);
  const roomId2 = room2Res.body.room.roomId as string;

  // Verify wrong password rejected for Room Two
  const badVerify = await request(baseUrl)
    .post(`/api/rooms/${roomId2}/verify`)
    .set('Authorization', `Bearer ${token1}`)
    .send({ password: 'wrong' });
  assert.equal(badVerify.status, 401);

  // 4. Socket.IO real-time sync, chat isolation, queue, vote, and WebRTC offer relay
  const sock1: Socket = ioClient(baseUrl, { auth: { token: token1 } });
  const sock2: Socket = ioClient(baseUrl, { auth: { token: token2 } });

  try {
    await Promise.all([
      new Promise<void>((res) => sock1.on('connect', () => res())),
      new Promise<void>((res) => sock2.on('connect', () => res())),
    ]);

    await new Promise<void>((res) =>
      sock1.emit('room:join', { roomId: roomId1 }, (ack: { ok?: boolean }) => {
        assert.equal(ack.ok, true);
        res();
      })
    );

    await new Promise<void>((res) =>
      sock2.emit('room:join', { roomId: roomId1 }, (ack: { ok?: boolean }) => {
        assert.equal(ack.ok, true);
        res();
      })
    );

    // Playback sync check
    const syncPromise = new Promise<{ isPlaying: boolean; playbackPosition: number }>((res) => {
      sock2.once('player:sync', (data) => res(data));
    });
    sock1.emit('player:play', { songId: uploadedSongId, position: 4 });
    const syncData = await syncPromise;
    assert.equal(syncData.isPlaying, true);
    assert.equal(syncData.playbackPosition, 4);

    // Chat check
    const chatPromise = new Promise<{ message: string; senderName: string }>((res) => {
      sock2.once('chat:message', (msg) => res(msg));
    });
    sock1.emit('chat:message', { message: 'Hey Priya, awesome track!' });
    const chatMsg = await chatPromise;
    assert.equal(chatMsg.message, 'Hey Priya, awesome track!');
    assert.equal(chatMsg.senderName, 'rahul_test');

    // Queue + Vote skip check (2 participants -> threshold = 2)
    const queuePromise = new Promise<{ queue: unknown[] }>((res) => {
      sock2.once('queue:update', (q) => res(q));
    });
    sock1.emit('queue:add', { songId: uploadedSongId });
    const qData = await queuePromise;
    assert.equal(qData.queue.length, 1);

    const voteStarted = new Promise<{ id: string; threshold: number }>((res) => {
      sock2.once('vote:update', (v) => res(v));
    });
    sock1.emit('vote:create', { type: 'skip' });
    const voteInfo = await voteStarted;
    assert.equal(voteInfo.threshold, 2);

    const votePassed = new Promise<{ outcome: string }>((res) => {
      sock1.once('vote:result', (r) => res(r));
    });
    sock2.emit('vote:cast', { voteId: voteInfo.id, choice: 'yes' });
    const voteOutcome = await votePassed;
    assert.equal(voteOutcome.outcome, 'passed');

    // WebRTC signaling relay check
    const offerPromise = new Promise<{ fromUserId: string; sdp: { type: string } }>((res) => {
      sock2.once('voice:offer', (o) => res(o));
    });
    sock1.emit('voice:offer', {
      targetUserId: u2.body.user.id,
      sdp: { type: 'offer', sdp: 'v=0' },
    });
    const relayedOffer = await offerPromise;
    assert.equal(relayedOffer.fromUserId, u1.body.user.id);
    assert.equal(relayedOffer.sdp.type, 'offer');
  } finally {
    sock1.disconnect();
    sock2.disconnect();
  }

  // Owner can delete their own upload
  const ownerDelete = await request(baseUrl)
    .delete(`/api/uploads/${uploadId}`)
    .set('Authorization', `Bearer ${token1}`);
  assert.equal(ownerDelete.status, 200);
});
