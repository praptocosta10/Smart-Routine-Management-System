import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatActionFromPayload, ChatResolveError, createChatActionResolver } from '../src/chat/geminiResolver';
import { UNIVERSITY_SAMPLE_PROJECT } from '../src/data/sampleData';

test('maps a generate payload to a typed action', () => {
  assert.deepEqual(chatActionFromPayload({ action: 'generate' }), { type: 'generate', message: undefined });
});

test('maps addCourse and moveClass payloads with their fields', () => {
  assert.deepEqual(
    chatActionFromPayload({
      action: 'addCourse',
      courseCode: 'ICE 3143',
      teacherName: 'AKP',
      roomName: 'Lab 305',
      batchName: 'L3T2',
      courseType: 'lab',
      sessionsPerWeek: 1,
      durationSlots: 2,
    }),
    {
      type: 'addCourse',
      courseCode: 'ICE 3143',
      courseTitle: undefined,
      teacherName: 'AKP',
      roomName: 'Lab 305',
      batchName: 'L3T2',
      courseType: 'lab',
      sessionsPerWeek: 1,
      durationSlots: 2,
      message: undefined,
    },
  );

  assert.deepEqual(
    chatActionFromPayload({ action: 'moveClass', courseCode: 'ICE 3141', day: 'Monday', startSlotIndex: 1 }),
    { type: 'moveClass', courseCode: 'ICE 3141', day: 'Monday', startSlotIndex: 1, message: undefined },
  );
});

test('rejects incomplete, unknown and invalid payloads', () => {
  assert.equal(chatActionFromPayload({ action: 'addCourse', courseCode: 'ICE 1' }), null);
  assert.equal(chatActionFromPayload({ action: 'moveClass', courseCode: 'ICE 1', day: 'Monday' }), null);
  assert.equal(chatActionFromPayload({ action: 'explode' }), null);
  assert.equal(chatActionFromPayload({ action: 'loadPreset', preset: 'primary' }), null);
  assert.equal(chatActionFromPayload({ action: 'reply' }), null);
  assert.equal(chatActionFromPayload('not an object'), null);
});

test('drops invalid enum values instead of failing the whole action', () => {
  assert.deepEqual(chatActionFromPayload({ action: 'addRoom', roomName: 'Room 9', roomType: 'Cave' }), {
    type: 'addRoom',
    roomName: 'Room 9',
    roomType: undefined,
    capacity: undefined,
    message: undefined,
  });
});

test('uses Groq with strict JSON schema when a Groq API key is configured', async () => {
  let requestInit: RequestInit | undefined;
  const resolver = createChatActionResolver({
    groqApiKey: 'gsk-test-key',
    groqModel: 'openai/gpt-oss-20b',
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
      requestInit = init;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify({ action: 'reply', message: 'No classes are unscheduled.' }) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });

  const action = await resolver.resolve("What's unscheduled?", UNIVERSITY_SAMPLE_PROJECT);
  const body = JSON.parse(String(requestInit?.body));

  assert.deepEqual(action, { type: 'reply', message: 'No classes are unscheduled.' });
  assert.equal(new Headers(requestInit?.headers).get('Authorization'), 'Bearer gsk-test-key');
  assert.equal(body.model, 'openai/gpt-oss-20b');
  assert.equal(body.response_format.json_schema.strict, true);
});

test('does not send a placeholder Groq key to the provider', async () => {
  let requestSent = false;
  const resolver = createChatActionResolver({
    groqApiKey: 'your_groq_api_key',
    fetchImpl: async () => {
      requestSent = true;
      return new Response('{}', { status: 200 });
    },
  });

  await assert.rejects(
    resolver.resolve("What's unscheduled?", UNIVERSITY_SAMPLE_PROJECT),
    (error: unknown) => error instanceof ChatResolveError && error.status === 400 && /GROQ_API_KEY/.test(error.message),
  );
  assert.equal(requestSent, false);
});
