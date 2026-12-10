import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type { CourseType, ProjectState, Room } from '../types';
import type { ChatAction, ChatPreset } from './types';
import { parseLocalChatAction } from './localFallback';

/**
 * Backend-only chat resolver. Provider API keys stay in the Express or Electron main
 * process; the renderer only ever receives a validated ChatAction.
 */

export class ChatResolveError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ChatResolveError';
    this.status = status;
  }
}

export interface ChatActionResolver {
  resolve(prompt: string, state: ProjectState): Promise<ChatAction>;
}

const ACTION_TYPES: ChatAction['type'][] = [
  'generate',
  'clearRoutine',
  'resetProject',
  'loadPreset',
  'addRoom',
  'addTeacher',
  'addBatch',
  'addCourse',
  'deleteCourse',
  'moveClass',
  'reply',
];

const ROOM_TYPES: Room['type'][] = ['Theory', 'Lab', 'Tutorial', 'Auditorium', 'Other'];
const COURSE_TYPES: CourseType[] = ['theory', 'lab', 'tutorial', 'project', 'other'];
const PRESETS: ChatPreset[] = ['university', 'highschool'];

const actionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    action: {
      type: Type.STRING,
      enum: ACTION_TYPES,
      description: 'The single app action that fulfils the request, or "reply" when no change should be made.',
    },
    message: {
      type: Type.STRING,
      description: 'Short user-facing sentence. Required for "reply"; optional context for other actions.',
    },
    courseCode: {
      type: Type.STRING,
      description:
        'Exact existing course code for deleteCourse/moveClass, or the new course code for addCourse (e.g. "ICE 3143").',
    },
    courseTitle: { type: Type.STRING, description: 'Optional course title for addCourse.' },
    teacherName: {
      type: Type.STRING,
      description: 'Existing teacher name or initial for addCourse; the new teacher name for addTeacher.',
    },
    teacherInitial: { type: Type.STRING, description: 'Optional initials for addTeacher.' },
    roomName: {
      type: Type.STRING,
      description: 'Existing room name for addCourse; the new room name for addRoom.',
    },
    roomType: { type: Type.STRING, enum: ROOM_TYPES, description: 'Room type for addRoom.' },
    batchName: {
      type: Type.STRING,
      description: 'Existing level-term name for addCourse; the new level-term name for addBatch.',
    },
    day: { type: Type.STRING, description: 'Teaching day for moveClass; must be one of the project days.' },
    startSlotIndex: {
      type: Type.INTEGER,
      description: 'Zero-based index of the starting time slot for moveClass, taken from the slots list.',
    },
    capacity: { type: Type.INTEGER, description: 'Seat capacity for addRoom.' },
    priority: { type: Type.INTEGER, description: 'Teacher priority for addTeacher (1 is highest).' },
    studentCount: { type: Type.INTEGER, description: 'Student count for addBatch.' },
    sessionsPerWeek: { type: Type.INTEGER, description: 'Sessions per week for addCourse (1-5).' },
    durationSlots: { type: Type.INTEGER, description: 'Consecutive slots per session for addCourse (1-3).' },
    courseType: { type: Type.STRING, enum: COURSE_TYPES, description: 'Course type for addCourse.' },
    preset: { type: Type.STRING, enum: PRESETS, description: 'Which demonstration preset to load.' },
  },
  required: ['action'],
};

const SYSTEM_INSTRUCTION = `You are the routine operator inside "Smart Routine Maker", an academic timetable app.
Translate one user request into exactly one app action and return JSON that matches the response schema. Never add prose outside the JSON.

Context you receive contains the live project: days, indexed time slots, rooms, level-terms (batches), teachers, courses, the currently scheduled classes and the unscheduled sessions. Use it to answer questions and to resolve names.

Rules:
- "generate": run the solver. Use when the user asks to generate/build/recreate the routine.
- "clearRoutine": remove scheduled classes only, keeping the setup.
- "resetProject": wipe the whole project back to the starter setup. Only when the user clearly asks to clear/reset everything.
- "loadPreset": replace the project with the "university" or "highschool" demonstration preset.
- "addRoom", "addTeacher", "addBatch": create a new setup entry. Never invent a room, teacher or level-term for "addCourse"; that action may only reference names that already exist in the context. If a referenced name is missing, use "reply" and ask for it.
- "addCourse": requires courseCode, teacherName, roomName and batchName. Default to 2 sessions per week and 1 slot per session unless the user says otherwise. Labs are usually "lab" with 2 slots.
- "deleteCourse": requires an exact existing courseCode. This also removes its scheduled sessions.
- "moveClass": requires an exact existing courseCode, a project day and the zero-based startSlotIndex of a real slot. Slots are listed with their labels, e.g. "second slot" is index 1. Convert day-and-time wording ("Monday at 9:50") to the matching day and slot index.
- "reply": use for questions (how many classes, what is unscheduled, who teaches what), greetings, help, unclear or ambiguous requests, or when required details are missing. Answer from the context; never guess numbers. Keep it short and practical. Never claim you changed something in a "reply".

Respond with the action field name exactly as listed. One action per turn.`;

function buildProjectContext(state: ProjectState) {
  const teacherName = (id: string) => state.teachers.find((teacher) => teacher.id === id)?.name ?? 'Unassigned';
  const roomName = (id: string) => state.rooms.find((room) => room.id === id)?.name ?? 'Unassigned';
  const batchName = (id: string) => state.batches.find((batch) => batch.id === id)?.name ?? 'Unassigned';
  const courseByCode = (id: string) => state.courses.find((course) => course.id === id);

  return {
    title: state.title,
    days: state.days,
    slots: state.slots.map((slot, index) => ({
      index,
      label: slot.label,
      group: slot.group,
      isBreak: Boolean(slot.isBreak),
    })),
    rooms: state.rooms.map((room) => ({
      id: room.id,
      name: room.name,
      type: room.type,
      capacity: room.capacity ?? null,
    })),
    batches: state.batches.map((batch) => ({
      id: batch.id,
      name: batch.name,
      department: batch.department ?? null,
      studentCount: batch.studentCount ?? null,
    })),
    teachers: state.teachers.map((teacher) => ({
      id: teacher.id,
      name: teacher.name,
      initial: teacher.initial,
      priority: teacher.priority,
      maxClassesPerDay: teacher.maxClassesPerDay ?? null,
    })),
    courses: state.courses.map((course) => ({
      id: course.id,
      code: course.code,
      title: course.title,
      teacher: teacherName(course.teacherId),
      room: roomName(course.roomId),
      batch: batchName(course.batchId),
      type: course.type,
      sessionsPerWeek: course.sessionsPerWeek,
      durationSlots: course.durationSlots,
    })),
    scheduled: state.routine.map((entry) => {
      const course = courseByCode(entry.courseId);
      return {
        code: course?.code ?? 'Unknown course',
        batch: course ? batchName(course.batchId) : 'Unknown batch',
        day: entry.day,
        startSlotIndex: entry.startSlotIndex,
        startSlotLabel: state.slots[entry.startSlotIndex]?.label ?? 'Unknown slot',
        durationSlots: entry.durationSlots,
        manualOverride: Boolean(entry.isManualOverride),
      };
    }),
    unscheduled: state.unscheduled.map((item) => ({
      code: item.course.code,
      batch: batchName(item.course.batchId),
      sessionIndex: item.sessionIndex,
      reason: item.reason,
    })),
    totals: {
      rooms: state.rooms.length,
      batches: state.batches.length,
      teachers: state.teachers.length,
      courses: state.courses.length,
      scheduledSessions: state.routine.length,
      unscheduledSessions: state.unscheduled.length,
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function integer(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

function parseJson(raw: string): Record<string, unknown> | null {
  const withoutFence = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  try {
    return asRecord(JSON.parse(withoutFence));
  } catch {
    return null;
  }
}

const groqActionSchema = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ACTION_TYPES },
    message: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    courseCode: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    courseTitle: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    teacherName: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    teacherInitial: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    roomName: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    roomType: { anyOf: [{ type: 'string', enum: ROOM_TYPES }, { type: 'null' }] },
    batchName: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    day: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    startSlotIndex: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    capacity: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    priority: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    studentCount: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    sessionsPerWeek: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    durationSlots: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    courseType: { anyOf: [{ type: 'string', enum: COURSE_TYPES }, { type: 'null' }] },
    preset: { anyOf: [{ type: 'string', enum: PRESETS }, { type: 'null' }] },
  },
  required: [
    'action',
    'message',
    'courseCode',
    'courseTitle',
    'teacherName',
    'teacherInitial',
    'roomName',
    'roomType',
    'batchName',
    'day',
    'startSlotIndex',
    'capacity',
    'priority',
    'studentCount',
    'sessionsPerWeek',
    'durationSlots',
    'courseType',
    'preset',
  ],
  additionalProperties: false,
};

class GroqApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GroqApiError';
    this.status = status;
  }
}

async function requestGroqAction(
  apiKey: string,
  model: string,
  prompt: string,
  context: ReturnType<typeof buildProjectContext>,
  fetchImpl: typeof fetch,
): Promise<string> {
  const response = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        {
          role: 'user',
          content: `Project context (JSON):\n${JSON.stringify(context)}\n\nUser request: ${prompt}`,
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'chat_action',
          strict: true,
          schema: groqActionSchema,
        },
      },
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(30_000),
  });

  const responseText = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(responseText);
  } catch {
    throw new GroqApiError(response.status || 502, 'Groq returned an invalid response.');
  }

  const responseRecord = asRecord(payload);
  if (!response.ok) {
    const apiError = asRecord(responseRecord?.error);
    throw new GroqApiError(
      response.status,
      text(apiError?.message) ?? `Groq request failed with status ${response.status}.`,
    );
  }

  const choices = responseRecord?.choices;
  const firstChoice = Array.isArray(choices) ? asRecord(choices[0]) : null;
  const message = asRecord(firstChoice?.message);
  const content = text(message?.content);
  if (!content) {
    throw new GroqApiError(502, 'Groq returned an empty chat response.');
  }
  return content;
}

function toChatAction(raw: Record<string, unknown>): ChatAction | null {
  const actionType = text(raw.action);
  const message = text(raw.message);

  switch (actionType) {
    case 'generate':
      return { type: 'generate', message };
    case 'clearRoutine':
      return { type: 'clearRoutine', message };
    case 'resetProject':
      return { type: 'resetProject', message };
    case 'loadPreset': {
      const preset = text(raw.preset) as ChatPreset | undefined;
      if (!preset || !PRESETS.includes(preset)) return null;
      return { type: 'loadPreset', preset, message };
    }
    case 'addRoom': {
      const roomName = text(raw.roomName);
      if (!roomName) return null;
      const roomType = text(raw.roomType) as Room['type'] | undefined;
      return {
        type: 'addRoom',
        roomName,
        roomType: roomType && ROOM_TYPES.includes(roomType) ? roomType : undefined,
        capacity: integer(raw.capacity),
        message,
      };
    }
    case 'addTeacher': {
      const teacherName = text(raw.teacherName);
      if (!teacherName) return null;
      return {
        type: 'addTeacher',
        teacherName,
        teacherInitial: text(raw.teacherInitial),
        priority: integer(raw.priority),
        message,
      };
    }
    case 'addBatch': {
      const batchName = text(raw.batchName);
      if (!batchName) return null;
      return { type: 'addBatch', batchName, studentCount: integer(raw.studentCount), message };
    }
    case 'addCourse': {
      const courseCode = text(raw.courseCode);
      const teacherName = text(raw.teacherName);
      const roomName = text(raw.roomName);
      const batchName = text(raw.batchName);
      if (!courseCode || !teacherName || !roomName || !batchName) return null;
      const courseType = text(raw.courseType) as CourseType | undefined;
      return {
        type: 'addCourse',
        courseCode,
        courseTitle: text(raw.courseTitle),
        teacherName,
        roomName,
        batchName,
        courseType: courseType && COURSE_TYPES.includes(courseType) ? courseType : undefined,
        sessionsPerWeek: integer(raw.sessionsPerWeek),
        durationSlots: integer(raw.durationSlots),
        message,
      };
    }
    case 'deleteCourse': {
      const courseCode = text(raw.courseCode);
      if (!courseCode) return null;
      return { type: 'deleteCourse', courseCode, message };
    }
    case 'moveClass': {
      const courseCode = text(raw.courseCode);
      const day = text(raw.day);
      const startSlotIndex = integer(raw.startSlotIndex);
      if (!courseCode || !day || startSlotIndex === undefined || startSlotIndex < 0) return null;
      return { type: 'moveClass', courseCode, day, startSlotIndex, message };
    }
    case 'reply': {
      if (!message) return null;
      return { type: 'reply', message };
    }
    default:
      return null;
  }
}

type ChatProvider = 'gemini' | 'groq';

function getUpstreamStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null || !('status' in err)) return undefined;
  const status = (err as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

export function chatActionFromPayload(payload: unknown): ChatAction | null {
  const record = asRecord(payload);
  return record ? toChatAction(record) : null;
}

function toResolveError(err: unknown, provider: ChatProvider): ChatResolveError {
  const upstreamStatus = getUpstreamStatus(err);
  const name = err instanceof Error ? err.name : 'UnknownError';
  const detail = err instanceof Error ? err.message : String(err);
  const providerName = provider === 'groq' ? 'Groq' : 'Gemini';
  const apiKeyName = provider === 'groq' ? 'GROQ_API_KEY' : 'GEMINI_API_KEY';
  const modelName = provider === 'groq' ? 'GROQ_CHAT_MODEL' : 'GEMINI_CHAT_MODEL';
  console.error(`[chat] ${providerName} request failed:`, { upstreamStatus, name, detail });

  if ((upstreamStatus === 400 || upstreamStatus === 401 || upstreamStatus === 403) && /api[_ ]key|unauthorized|invalid.*key/i.test(detail)) {
    return new ChatResolveError(
      `${providerName} rejected the configured API key. Check ${apiKeyName} in the backend .env file.`,
      502,
    );
  }
  if (upstreamStatus === 400 || upstreamStatus === 404) {
    return new ChatResolveError(
      `${providerName} rejected the assistant request. Check ${modelName} in the backend .env file, then retry.`,
      502,
    );
  }
  if (upstreamStatus === 429) {
    return new ChatResolveError(`${providerName} quota or rate limit reached. Wait a little and retry.`, 429);
  }
  if (upstreamStatus === 401 || upstreamStatus === 403) {
    return new ChatResolveError(`${providerName} rejected the configured API key. Check ${apiKeyName} in the backend .env file.`, 502);
  }
  if (name === 'TimeoutError' || name === 'AbortError') {
    return new ChatResolveError(`${providerName} took too long to answer. Please retry.`, 504);
  }
  if (err instanceof TypeError || (upstreamStatus !== undefined && upstreamStatus >= 500)) {
    return new ChatResolveError(`${providerName} is temporarily unreachable. Check your connection and retry.`, 503);
  }
  return new ChatResolveError('The assistant could not process that request. Please retry.', 502);
}

export function createChatActionResolver(
  options: {
    apiKey?: string;
    model?: string;
    groqApiKey?: string;
    groqModel?: string;
    fetchImpl?: typeof fetch;
  } = {},
): ChatActionResolver {
  const geminiKey = (options.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  const configuredGroqKey = (options.groqApiKey ?? process.env.GROQ_API_KEY)?.trim();
  // A placeholder key must never be sent to a provider; treat it as unconfigured.
  const groqKey =
    configuredGroqKey && !/^(your_|replace_with_)/i.test(configuredGroqKey) ? configuredGroqKey : undefined;
  const geminiModel = options.model ?? process.env.GEMINI_CHAT_MODEL ?? 'gemini-3.6-flash';
  const groqModel = options.groqModel ?? process.env.GROQ_CHAT_MODEL ?? 'openai/gpt-oss-20b';
  const fetchImpl = options.fetchImpl ?? fetch;
  let client: GoogleGenAI | null = null;

  const getClient = (): GoogleGenAI => {
    if (!client) {
      client = new GoogleGenAI({
        apiKey: geminiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          timeout: 30000,
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return client;
  };

  return {
    async resolve(prompt: string, state: ProjectState): Promise<ChatAction> {
      const request = prompt.trim();
      if (!request) {
        throw new ChatResolveError('Please type what you would like the assistant to do.', 400);
      }

      const context = buildProjectContext(state);

      // Groq is the preferred provider, Gemini the fallback. Trying both means a provider
      // rate limit or outage still resolves the request instead of failing the chat turn.
      const attempts: { provider: ChatProvider; run: () => Promise<string | undefined> }[] = [];
      if (groqKey) {
        attempts.push({
          provider: 'groq',
          run: () => requestGroqAction(groqKey, groqModel, request, context, fetchImpl),
        });
      }
      if (geminiKey && !/^(your_|replace_with_)/i.test(geminiKey)) {
        attempts.push({
          provider: 'gemini',
          run: async () => {
            const response = await getClient().models.generateContent({
              model: geminiModel,
              contents: `Project context (JSON):\n${JSON.stringify(context)}\n\nUser request: ${request}`,
              config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                responseMimeType: 'application/json',
                responseSchema: actionSchema,
                temperature: 0.2,
              },
            });
            return response.text?.trim();
          },
        });
      }

      if (attempts.length === 0) {
        throw new ChatResolveError(
          'Set GROQ_API_KEY or GEMINI_API_KEY in the backend .env file to enable the Routine Assistant.',
          400,
        );
      }

      let rawText: string | undefined;
      let lastError: ChatResolveError | null = null;
      for (const attempt of attempts) {
        try {
          rawText = await attempt.run();
          if (rawText) break;
          lastError = new ChatResolveError('The assistant returned an empty answer. Please retry.', 502);
        } catch (err) {
          lastError = err instanceof ChatResolveError ? err : toResolveError(err, attempt.provider);
        }
      }

      if (!rawText) {
        // Both providers failed (rejected key, quota, outage). The documented commands still work through
        // the built-in parser, so a provider problem never leaves the assistant unable to change the project.
        const localAction = parseLocalChatAction(request, state);
        if (localAction) return localAction;
        throw lastError ?? new ChatResolveError('The assistant could not process that request. Please retry.', 502);
      }

      const action = chatActionFromPayload(parseJson(rawText));
      if (!action) {
        const localAction = parseLocalChatAction(request, state);
        if (localAction) return localAction;
        return {
          type: 'reply',
          message:
            'I could not turn that into an app action. Try naming the thing to change, for example “generate the routine”, “add a room called Room 501 with capacity 45” or “move ICE 3143 to Monday slot 2”.',
        };
      }
      return action;
    },
  };
}
